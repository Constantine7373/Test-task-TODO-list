<template>
  <div class="editor">
    <h2 class="editor__title">
      {{ route.query.id === undefined && noteId === undefined ? 'Создание заметки' : 'Редактирование заметки' }}
    </h2>
    <div class="editor__controls">
      <Btn
        :disabled="!draft || locked"
        @click="saveNote"
      >
        {{ noteId === undefined ? 'Создать' : 'Сохранить' }}
      </Btn>
      <Btn
        :disabled="locked && !loadError"
        @click="pendingConfirmation = 'cancel'"
      >
        Отменить
      </Btn>
      <Btn
        v-if="noteId !== undefined"
        type="critical"
        :disabled="locked"
        @click="pendingConfirmation = 'delete'"
      >
        Удалить
      </Btn>
    </div>
    <p
      v-if="isLoading"
      role="status"
    >
      Загрузка заметки…
    </p>
    <p v-else-if="loadError">
      {{ loadError }}
    </p>
    <fieldset
      v-else-if="draft"
      :disabled="locked"
      class="editor__fields"
    >
      <NoteItem
        :model="draft"
        @edit="editDraft"
        @focusout="finishText"
      />
    </fieldset>
    <p
      v-if="draft && !writable"
      role="status"
    >
      {{ workerBusy ? 'Выполняется запрос…' : 'Ожидание права редактирования…' }}
    </p>
    <ConfirmDialog
      :model-value="pendingConfirmation !== undefined"
      :message="confirmMessage"
      :confirm-action="confirmAction"
      @update:model-value="pendingConfirmation = undefined"
    />
  </div>
</template>

<script setup lang="ts">
import type { Note } from '~~/shared/types/note'
import type { LocationQueryRaw } from 'vue-router'
import type { EditorDraft, EditorEdit, SessionEvent } from '~/utils/editor-session'
import { applyEdit } from '~/utils/editor-session'
import { EditorHistory } from '~/utils/editor-history'
import { connectEditor } from '~/utils/connect-editor'
import ConfirmDialog from '~/components/ConfirmDialog.vue'
import NoteItem from '~/components/NoteItem.vue'
import Btn from '~/components/buttons/Btn.vue'
import { useNotificationsStore } from '~/stores/notifications'

const noteStore = useNoteStore()
const notificationStore = useNotificationsStore()

const route = useRoute()
const router = useRouter()
const draft = ref<EditorDraft>()
const noteId = ref<Note['id']>()
const isLoading = ref(true)
const isSaving = ref(false)
const isDeleting = ref(false)
const isBusy = computed(() => isSaving.value || isDeleting.value)
const writable = ref(false)
const workerBusy = ref(false)
const locked = computed(() => !writable.value || isBusy.value || workerBusy.value)
const loadError = ref('')
const pendingConfirmation = ref<'cancel' | 'delete'>()

const confirmMessage = computed(() => pendingConfirmation.value === 'delete' ? 'Удалить эту заметку?' : 'Выйти из редактора? Несохранённые изменения будут потеряны.')
const confirmAction = computed(() => pendingConfirmation.value === 'delete' ? deleteNote : cancelEditing)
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
}

function showSavedId(id: number) {
  noteId.value = id
  sessionKey = `note:${id}`
  const query: LocationQueryRaw = { ...route.query, id: String(id) }
  delete query.draftId
  void router.replace({ query }).catch(() => notificationStore.notify('error', 'Не удалось обновить адрес заметки.'))
}

function leaveDeletedNote() {
  disconnect()
  draft.value = undefined
  void router.replace('/').catch(() => notificationStore.notify('error', 'Не удалось открыть главную страницу.'))
}

function receive(event: SessionEvent) {
  if (event.type === 'ready') {
    draft.value = event.draft
    isLoading.value = false
  }
  else if (event.type === 'edit' && draft.value) applyEdit(draft.value, event.edit)
  else if (event.type === 'busy') workerBusy.value = event.value
  else if (event.type === 'saved') {
    const created = noteId.value === undefined
    noteStore.recordSaved(event.note)
    if (created) showSavedId(event.note.id)
    if (event.own) notificationStore.notify('success', created ? 'Заметка создана.' : 'Изменения сохранены.')
  }
  else if (event.type === 'deleted') {
    noteStore.recordDeleted(event.note)
    if (event.own) notificationStore.notify('success', 'Заметка удалена.')
    leaveDeletedNote()
  }
  else if (event.type === 'failed') {
    notificationStore.notify('error', event.action === 'delete' ? 'Не удалось удалить заметку.' : 'Не удалось сохранить заметку.')
  }
  else if (event.type === 'error') {
    disconnect()
    draft.value = undefined
    isLoading.value = false
    loadError.value = 'Не удалось открыть сессию заметки.'
    notificationStore.notify('error', loadError.value)
  }
}

async function openSession() {
  const rawId = route.query.id
  const rawDraftId = route.query.draftId
  if (rawId === undefined && !(typeof rawDraftId === 'string' && rawDraftId.length)) {
    disconnect()
    draft.value = undefined
    isLoading.value = true
    await router.replace({ query: { ...route.query, draftId: crypto.randomUUID() } })
    return
  }

  const id = rawId === undefined ? undefined : Number(rawId)
  const key = id === undefined ? `draft:${rawDraftId}` : `note:${id}`
  if (sessionKey === key) return
  disconnect()
  sessionKey = key
  pendingConfirmation.value = undefined
  noteId.value = undefined
  loadError.value = ''
  draft.value = undefined
  isLoading.value = true

  try {
    if (id !== undefined && (typeof rawId !== 'string' || !/^\d+$/.test(rawId) || !Number.isSafeInteger(id) || id < 1))
      throw new Error('Invalid note ID')
    if (typeof SharedWorker === 'function') {
      connection = connectEditor(key, id, (event) => {
        if (event.type === 'ready') noteId.value = id ?? noteId.value
        receive(event)
      }, (value) => {
        writable.value = value
        if (!value) pendingConfirmation.value = undefined
      })
    }
    else {
      const note = id === undefined ? { title: '', items: [] } : await noteStore.getNote(id)
      if (sessionKey !== key) return
      noteId.value = id
      localHistory = new EditorHistory()
      writable.value = true
      receive({ type: 'ready', revision: 0, draft: { title: note.title, items: note.items.map(item => ({ ...item, key: crypto.randomUUID() })) } })
    }
  }
  catch {
    if (sessionKey === key) receive({ type: 'error' })
  }
}

function resume(event: PageTransitionEvent) {
  if (event.persisted) void openSession()
}

onMounted(() => {
  watch([() => route.query.id, () => route.query.draftId], openSession, { immediate: true })
  window.addEventListener('pagehide', disconnect)
  window.addEventListener('pageshow', resume)
})

onBeforeUnmount(() => {
  disconnect()
  window.removeEventListener('pagehide', disconnect)
  window.removeEventListener('pageshow', resume)
})

function editDraft(edit: EditorEdit) {
  if (!draft.value || locked.value) return
  if (localHistory) localHistory.apply(draft.value, edit)
  else if (connection?.edit(edit)) applyEdit(draft.value, edit)
}

function finishText() {
  connection?.history('finishText')
  localHistory?.finishText()
}

async function saveNote() {
  const currentDraft = draft.value
  if (!currentDraft || locked.value) return
  if (connection) return connection.persist('save')

  const id = noteId.value
  const currentRoute = router.currentRoute.value
  const history = localHistory
  history?.finishText()
  isSaving.value = true

  try {
    const saved = id === undefined
      ? await noteStore.createNote(currentDraft)
      : await noteStore.updateNote({ ...currentDraft, id })
    history?.reset()

    if (id === undefined && router.currentRoute.value === currentRoute) {
      showSavedId(saved.id)
    }

    notificationStore.notify('success', id === undefined ? 'Заметка создана.' : 'Изменения сохранены.')
  }
  catch {
    notificationStore.notify('error', id === undefined ? 'Не удалось создать заметку.' : 'Не удалось сохранить изменения.')
  }
  finally {
    isSaving.value = false
  }
}

async function cancelEditing() {
  if (locked.value && !loadError.value) return
  connection?.history('resetHistory')
  localHistory?.reset()
  await router.push('/')
}

async function deleteNote() {
  const id = noteId.value
  if (id === undefined || locked.value) return
  if (connection) return connection.persist('delete')

  const currentRoute = router.currentRoute.value
  isDeleting.value = true

  try {
    await noteStore.deleteNote(id)
    notificationStore.notify('success', 'Заметка удалена.')

    if (router.currentRoute.value === currentRoute) {
      leaveDeletedNote()
    }
  }
  catch {
    notificationStore.notify('error', 'Не удалось удалить заметку.')
  }
  finally {
    isDeleting.value = false
  }
}
</script>

<style scoped>
.editor__fields {
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
}
</style>
