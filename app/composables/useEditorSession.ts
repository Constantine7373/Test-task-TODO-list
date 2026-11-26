import type { Ref } from 'vue'
import type { NoteDraft } from '~~/shared/types/note'
import type { EditorDraft, EditorEdit, SessionEvent, StoredDraft } from '~/utils/editor-session'
import { useDraftStorage } from './useDraftStorage'
import { connectEditor } from '~/utils/connect-editor'
import { EditorHistory } from '~/utils/editor-history'
import { applyEdit, sameNote } from '~/utils/editor-session'

type EditorTarget = { key: string, id?: number } | 'new' | 'invalid'
type NoteAction = 'create' | 'update' | 'delete'

interface EditorSessionOptions {
  onNewDraft: () => void
  onCreated: (id: number) => void
  onDeleted: () => void
  onCancelled: () => void
  onNotFound: () => void
  onSuccess: (action: NoteAction) => void
  onError: (action: NoteAction | 'open' | 'save' | 'storage') => void
}

/** Управляет сессией заметки, историей и восстановлением черновика. Навигацию и уведомления делегирует странице. */
export function useEditorSession(target: Readonly<Ref<EditorTarget>>, options: EditorSessionOptions) {
  const noteStore = useNoteStore()
  const router = useRouter()
  const draft = ref<EditorDraft>()
  const noteId = ref<number>()
  const isLoading = ref(true)
  const loadFailed = ref(false)
  const writable = ref(false)
  const workerBusy = ref(false)
  const localBusy = ref(false)
  const recoveryPending = ref(false)
  const recoveryOpen = computed(() => recoveryPending.value && writable.value)
  const locked = computed(() => recoveryPending.value || !writable.value || localBusy.value || workerBusy.value)
  const storage = useDraftStorage(() => options.onError('storage'))
  let revision = 0
  let sessionId = ''
  let base: NoteDraft | undefined
  let localStored: StoredDraft | undefined
  const canUndo = ref(false)
  const canRedo = ref(false)
  const pendingHistory = ref(0)

  let connection: ReturnType<typeof connectEditor> | undefined
  let sessionKey: string | undefined
  let localHistory: EditorHistory | undefined

  /** Записывает ожидающий черновик перед отключением порта и сбрасывает состояние вкладки. */
  function disconnect() {
    storage.flush()
    recoveryPending.value = false
    localStored = undefined
    base = undefined
    revision = 0
    localHistory?.reset()
    localHistory = undefined
    connection?.close()
    connection = undefined
    sessionKey = undefined
    writable.value = false
    workerBusy.value = false
    localBusy.value = false
    canUndo.value = false
    canRedo.value = false
    pendingHistory.value = 0
  }

  /** После создания заметки переводит сессию и адрес редактора на серверный ID. */
  function adoptSavedId(id: number) {
    noteId.value = id
    sessionKey = `note:${id}`
    options.onCreated(id)
  }

  /** Закрывает сессию удалённой заметки и передаёт управление странице. */
  function closeDeletedNote() {
    disconnect()
    draft.value = undefined
    options.onDeleted()
  }

  /** Обновляет состояние вкладки по событиям общей сессии. */
  function receive(event: SessionEvent) {
    if (event.type === 'ready') {
      // Снимок содержит и рабочий черновик, и базу для сравнения при автосохранении.
      sessionId = event.sessionId
      revision = event.revision
      base = event.base
      recoveryPending.value = event.recoveryPending
      draft.value = event.draft
      isLoading.value = false
    }
    else if (event.type === 'edit' && draft.value) {
      applyEdit(draft.value, event.edit)
      revision = event.revision
      // Содержимое обновляют все вкладки, локальную запись планирует владелец права ввода.
      if (writable.value) scheduleDraft()
    }
    else if (event.type === 'history') {
      // Доступность кнопок получают все вкладки, подтверждение команды — только её отправитель.
      canUndo.value = event.canUndo
      canRedo.value = event.canRedo
      if (event.completed) pendingHistory.value--
    }
    else if (event.type === 'busy') workerBusy.value = event.value
    else if (event.type === 'saved') {
      // После создания нужно очистить локальную запись по прежнему ключу draftId.
      if (sessionKey) storage.remove(sessionKey, sessionId, event.revision)
      base = event.note
      const created = noteId.value === undefined
      noteStore.recordSaved(event.note)
      if (created) adoptSavedId(event.note.id)
      if (event.own) options.onSuccess(created ? 'create' : 'update')
    }
    else if (event.type === 'deleted') {
      // Заметка удалена для всех вкладок. Уведомление показывает инициатор запроса.
      storage.removeDeleted(event.note.id)
      noteStore.recordDeleted(event.note)
      if (event.own) options.onSuccess('delete')
      closeDeletedNote()
    }
    else if (event.type === 'cancelled') {
      if (sessionKey) storage.remove(sessionKey, sessionId, event.revision)
      disconnect()
      draft.value = undefined
      options.onCancelled()
    }
    // После ошибки записи сессия остаётся открытой для повторной попытки.
    else if (event.type === 'failed') options.onError(event.action)
    else if (event.type === 'error' || event.type === 'notFound') {
      disconnect()
      draft.value = undefined
      isLoading.value = false
      loadFailed.value = true
      if (event.type === 'notFound') options.onNotFound()
      else options.onError('open')
    }
  }

  /** Открывает сессию для текущего адреса и проверяет наличие локального черновика. */
  async function openSession() {
    const next = target.value
    const key = typeof next === 'string' ? next : next.key
    // Обновление маршрута после создания может указывать на уже открытую сессию.
    if (sessionKey === key) return
    disconnect()
    sessionKey = key
    noteId.value = undefined
    draft.value = undefined
    isLoading.value = true
    loadFailed.value = false

    // Для новой заметки страница сначала выдаёт draftId. Ошибочный ID завершает загрузку.
    if (next === 'new') return options.onNewDraft()
    if (next === 'invalid') return receive({ type: 'error' })
    const { id } = next
    const stored = storage.read(key)
    if (typeof SharedWorker === 'function') {
      // Воркер решает, использовать ли найденную запись или подключить вкладку к живой сессии.
      try {
        connection = connectEditor(key, id, (event) => {
          if (event.type === 'ready' && id !== undefined) noteId.value = id
          receive(event)
        }, (value) => {
          // До передачи права ввода дописываем изменения предыдущего владельца.
          if (!value) storage.flush()
          writable.value = value
        }, stored)
      }
      catch {
        receive({ type: 'error' })
      }
      return
    }

    // В одновкладочном режиме история и решение о восстановлении принадлежат этой вкладке.
    const history = new EditorHistory()
    localHistory = history
    try {
      const note = id === undefined ? { title: '', items: [] } : await noteStore.getNote(id)
      // Пока загружалась заметка, пользователь мог открыть другую сессию.
      if (localHistory !== history) return
      noteId.value = id
      draft.value = { title: note.title, items: note.items.map(item => ({ ...item, key: crypto.randomUUID() })) }
      base = note
      sessionId = stored?.sessionId ?? crypto.randomUUID()
      revision = stored?.revision ?? 0
      localStored = stored && !sameNote(stored.draft, note) ? stored : undefined
      recoveryPending.value = !!localStored
      isLoading.value = false
      writable.value = true
    }
    catch (error) {
      if (localHistory !== history) return
      const missing = error && typeof error === 'object' && 'statusCode' in error && error.statusCode === 404
      receive({ type: missing ? 'notFound' : 'error' })
    }
  }

  /** Восстанавливает подключение после возврата страницы из кеша переходов браузера (bfcache). */
  function resume(event: PageTransitionEvent) {
    if (event.persisted) void openSession()
  }

  /** При скрытии страницы записывает ожидающие правки до возможной приостановки фоновых таймеров. */
  function flushWhenHidden() {
    if (document.hidden) storage.flush()
  }

  onMounted(() => {
    watch(target, openSession, { immediate: true })
    window.addEventListener('pagehide', disconnect)
    window.addEventListener('pageshow', resume)
    document.addEventListener('visibilitychange', flushWhenHidden)
  })

  onBeforeUnmount(() => {
    disconnect()
    window.removeEventListener('pagehide', disconnect)
    window.removeEventListener('pageshow', resume)
    document.removeEventListener('visibilitychange', flushWhenHidden)
  })

  /** Переносит доступность undo и redo из локальной истории в состояние кнопок. */
  function syncLocalHistory() {
    canUndo.value = localHistory?.canUndo ?? false
    canRedo.value = localHistory?.canRedo ?? false
  }

  /** Применяет ручную правку и планирует запись обновлённой ревизии. */
  function editDraft(edit: EditorEdit) {
    // Пока воркер подтверждает undo/redo, форма ещё может показывать предыдущую версию текста.
    if (!draft.value || locked.value || pendingHistory.value) return
    if (localHistory) {
      if (!localHistory.apply(draft.value, edit)) return
      syncLocalHistory()
    }
    // Владелец отображает правку сразу после отправки команды через свой порт.
    else if (connection?.edit(edit)) applyEdit(draft.value, edit)
    else return
    revision++
    scheduleDraft()
  }

  /** Планирует запись рабочей ревизии. Пока открыт вопрос о восстановлении, запись приостановлена. */
  function scheduleDraft() {
    if (sessionKey && draft.value && base && !recoveryPending.value)
      storage.schedule(sessionKey, sessionId, revision, draft.value, base)
  }

  /** Применяет выбор владельца в диалоге восстановления. Явный отказ удаляет локальную запись. */
  function resolveRecovery(restore: boolean) {
    if (!recoveryOpen.value || !sessionKey) return
    if (connection) {
      // Право ввода могло перейти другой вкладке, пока диалог был открыт.
      if (!connection.recover(restore)) return
    }
    else {
      // Локальная сессия начинает редактирование с пустой историей при любом выборе.
      if (restore && localStored) draft.value = localStored.draft
      localStored = undefined
      localHistory?.reset()
      revision++
      recoveryPending.value = false
    }
    if (!restore) storage.remove(sessionKey, sessionId, revision)
  }

  /** Отменяет или повторяет шаг. Ответ общей сессии обрабатывается в receive. */
  function travel(direction: 'undo' | 'redo') {
    if (!draft.value || locked.value) return
    if (localHistory) {
      if (localHistory.travel(draft.value, direction)) {
        // Ревизия меняется только при переходе на существующий шаг истории.
        revision++
        scheduleDraft()
      }
      syncLocalHistory()
    }
    else if (connection?.history(direction)) pendingHistory.value++
  }

  /** Фиксирует непрерывный ввод в поле как завершённый шаг истории. */
  function finishText() {
    connection?.history('finishText')
    localHistory?.finishText()
  }

  /** Завершает редактирование во всех вкладках после явного подтверждения. */
  function cancelEditing() {
    if (locked.value && !loadFailed.value) return
    if (connection) return connection.persist('cancelEditing')
    if (sessionKey) storage.remove(sessionKey, sessionId, revision)
    disconnect()
    draft.value = undefined
    options.onCancelled()
  }

  /** Сохраняет текущий черновик, создавая заметку при первом сохранении. */
  async function saveNote() {
    if (!draft.value || locked.value) return
    // Общий запрос координирует воркер. Его результат получат все подключённые редакторы.
    if (connection) return connection.persist('save')

    const id = noteId.value
    const history = localHistory
    const currentRoute = router.currentRoute.value
    const savedDraft = { key: sessionKey, sessionId, revision }
    history?.finishText()
    storage.flush()
    localBusy.value = true
    try {
      const saved = id === undefined
        ? await noteStore.createNote(draft.value)
        : await noteStore.updateNote({ ...draft.value, id })
      if (savedDraft.key) storage.remove(savedDraft.key, savedDraft.sessionId, savedDraft.revision)
      if (localHistory === history) {
        base = saved
        history?.reset()
        syncLocalHistory()
        if (id === undefined && router.currentRoute.value === currentRoute) adoptSavedId(saved.id)
      }
      options.onSuccess(id === undefined ? 'create' : 'update')
    }
    catch {
      options.onError(id === undefined ? 'create' : 'update')
    }
    finally {
      if (localHistory === history) localBusy.value = false
    }
  }

  /** Удаляет сохранённую заметку и закрывает связанный с ней редактор после успеха. */
  async function deleteNote() {
    const id = noteId.value
    if (id === undefined || locked.value) return
    if (connection) return connection.persist('delete')

    const history = localHistory
    const currentRoute = router.currentRoute.value
    localBusy.value = true
    try {
      await noteStore.deleteNote(id)
      storage.removeDeleted(id)
      options.onSuccess('delete')
      // Закрываем редактор, только если ответ всё ещё относится к текущей заметке и маршруту.
      if (localHistory === history && router.currentRoute.value === currentRoute) {
        closeDeletedNote()
      }
    }
    catch {
      options.onError('delete')
    }
    finally {
      if (localHistory === history) localBusy.value = false
    }
  }

  return {
    draft, noteId, isLoading, loadFailed, writable, workerBusy, locked, canUndo, canRedo, pendingHistory,
    editDraft, travel, finishText, cancelEditing, saveNote, deleteNote, recoveryOpen, resolveRecovery,
  }
}
