import type { Ref } from 'vue'
import type { EditorDraft, EditorEdit, SessionEvent } from '~/utils/editor-session'
import { connectEditor } from '~/utils/connect-editor'
import { EditorHistory } from '~/utils/editor-history'
import { applyEdit } from '~/utils/editor-session'

type EditorTarget = { key: string, id?: number } | 'new' | 'invalid'
type NoteAction = 'create' | 'update' | 'delete'

interface EditorSessionOptions {
  onNewDraft: () => void
  onCreated: (id: number) => void
  onDeleted: () => void
  onSuccess: (action: NoteAction) => void
  onError: (action: NoteAction | 'open' | 'save') => void
}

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
  const locked = computed(() => !writable.value || localBusy.value || workerBusy.value)
  const canUndo = ref(false)
  const canRedo = ref(false)
  const pendingHistory = ref(0)

  let connection: ReturnType<typeof connectEditor> | undefined
  let sessionKey: string | undefined
  let localHistory: EditorHistory | undefined

  function disconnect() {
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

  function adoptSavedId(id: number) {
    noteId.value = id
    sessionKey = `note:${id}`
    options.onCreated(id)
  }

  function closeDeletedNote() {
    disconnect()
    draft.value = undefined
    options.onDeleted()
  }

  function receive(event: SessionEvent) {
    if (event.type === 'ready') {
      draft.value = event.draft
      isLoading.value = false
    }
    else if (event.type === 'edit' && draft.value) applyEdit(draft.value, event.edit)
    else if (event.type === 'history') {
      canUndo.value = event.canUndo
      canRedo.value = event.canRedo
      if (event.completed) pendingHistory.value--
    }
    else if (event.type === 'busy') workerBusy.value = event.value
    else if (event.type === 'saved') {
      const created = noteId.value === undefined
      noteStore.recordSaved(event.note)
      if (created) adoptSavedId(event.note.id)
      if (event.own) options.onSuccess(created ? 'create' : 'update')
    }
    else if (event.type === 'deleted') {
      noteStore.recordDeleted(event.note)
      if (event.own) options.onSuccess('delete')
      closeDeletedNote()
    }
    else if (event.type === 'failed') options.onError(event.action)
    else if (event.type === 'error') {
      disconnect()
      draft.value = undefined
      isLoading.value = false
      loadFailed.value = true
      options.onError('open')
    }
  }

  async function openSession() {
    const next = target.value
    const key = typeof next === 'string' ? next : next.key
    if (sessionKey === key) return
    disconnect()
    sessionKey = key
    noteId.value = undefined
    draft.value = undefined
    isLoading.value = true
    loadFailed.value = false

    if (next === 'new') return options.onNewDraft()
    if (next === 'invalid') return receive({ type: 'error' })
    const { id } = next
    if (typeof SharedWorker === 'function') {
      try {
        connection = connectEditor(key, id, (event) => {
          if (event.type === 'ready' && id !== undefined) noteId.value = id
          receive(event)
        }, (value) => { writable.value = value })
      }
      catch {
        receive({ type: 'error' })
      }
      return
    }

    const history = new EditorHistory()
    localHistory = history
    try {
      const note = id === undefined ? { title: '', items: [] } : await noteStore.getNote(id)
      if (localHistory !== history) return
      noteId.value = id
      draft.value = { title: note.title, items: note.items.map(item => ({ ...item, key: crypto.randomUUID() })) }
      isLoading.value = false
      writable.value = true
    }
    catch {
      if (localHistory === history) receive({ type: 'error' })
    }
  }

  function resume(event: PageTransitionEvent) {
    if (event.persisted) void openSession()
  }

  onMounted(() => {
    watch(target, openSession, { immediate: true })
    window.addEventListener('pagehide', disconnect)
    window.addEventListener('pageshow', resume)
  })

  onBeforeUnmount(() => {
    disconnect()
    window.removeEventListener('pagehide', disconnect)
    window.removeEventListener('pageshow', resume)
  })

  function syncLocalHistory() {
    canUndo.value = localHistory?.canUndo ?? false
    canRedo.value = localHistory?.canRedo ?? false
  }

  function editDraft(edit: EditorEdit) {
    if (!draft.value || locked.value || pendingHistory.value) return
    if (localHistory) {
      localHistory.apply(draft.value, edit)
      syncLocalHistory()
    }
    else if (connection?.edit(edit)) applyEdit(draft.value, edit)
  }

  function travel(direction: 'undo' | 'redo') {
    if (!draft.value || locked.value) return
    if (localHistory) {
      localHistory.travel(draft.value, direction)
      syncLocalHistory()
    }
    else if (connection?.history(direction)) pendingHistory.value++
  }

  function finishText() {
    connection?.history('finishText')
    localHistory?.finishText()
  }

  function resetHistory() {
    connection?.history('resetHistory')
    localHistory?.reset()
    if (localHistory) syncLocalHistory()
  }

  async function saveNote() {
    if (!draft.value || locked.value) return
    if (connection) return connection.persist('save')

    const id = noteId.value
    const history = localHistory
    const currentRoute = router.currentRoute.value
    history?.finishText()
    localBusy.value = true
    try {
      const saved = id === undefined
        ? await noteStore.createNote(draft.value)
        : await noteStore.updateNote({ ...draft.value, id })
      if (localHistory === history) {
        resetHistory()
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

  async function deleteNote() {
    const id = noteId.value
    if (id === undefined || locked.value) return
    if (connection) return connection.persist('delete')

    const history = localHistory
    const currentRoute = router.currentRoute.value
    localBusy.value = true
    try {
      await noteStore.deleteNote(id)
      options.onSuccess('delete')
      if (localHistory === history && router.currentRoute.value === currentRoute) closeDeletedNote()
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
    editDraft, travel, finishText, resetHistory, saveNote, deleteNote,
  }
}
