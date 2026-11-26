<template>
  <div
    ref="editor"
    class="editor"
  >
    <NuxtLink
      to="/"
      class="editor__back"
    >
      ← К заметкам
    </NuxtLink>
    <h1 class="editor__title">
      {{ pageTitle }}
    </h1>
    <div class="editor__controls">
      <Btn
        type="primary"
        :disabled="!draft || locked"
        @click="save"
      >
        {{ noteId === undefined ? 'Создать' : 'Сохранить' }}
      </Btn>
      <div
        class="editor__history"
        role="group"
        aria-label="История изменений"
      >
        <Btn
          :disabled="locked || !canUndo || pendingHistory > 0"
          aria-keyshortcuts="Control+Z Meta+Z"
          title="Отменить изменение (Ctrl+Z или ⌘Z)"
          @click="!dialogOpen && travel('undo')"
        >
          Отменить
        </Btn>
        <Btn
          :disabled="locked || !canRedo || pendingHistory > 0"
          aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z"
          title="Повторить изменение (Ctrl+Shift+Z или ⇧⌘Z)"
          @click="!dialogOpen && travel('redo')"
        >
          Повторить
        </Btn>
      </div>
    </div>
    <p
      v-if="isLoading"
      role="status"
    >
      Загрузка заметки…
    </p>
    <div v-else-if="loadFailed">
      <p role="status">
        {{ openError }}
      </p>
      <Btn @click="retry">
        Повторить загрузку
      </Btn>
    </div>
    <fieldset
      v-else-if="draft"
      :disabled="locked"
      class="editor__fields"
    >
      <NoteItem
        :model="draft"
        :history-pending="pendingHistory > 0"
        @edit="editDraft"
        @focusout="finishText"
      />
    </fieldset>
    <p
      v-if="draft"
      class="editor__status"
      role="status"
    >
      {{ status }}
    </p>
    <p
      v-if="actionError || storageError"
      class="editor__error"
      role="status"
    >
      {{ actionError || 'Черновик недоступен в хранилище браузера. Заметку можно сохранить вручную.' }}
    </p>
    <Btn
      v-if="connectionLost"
      @click="retry"
    >
      Подключиться снова
    </Btn>
    <div
      v-if="interruptedDraft && !recoveryOpen"
      class="editor__copy"
    >
      <label for="interrupted-draft">Черновик до обрыва связи</label>
      <textarea
        id="interrupted-draft"
        :value="interruptedText"
        readonly
        rows="4"
      />
    </div>
    <footer
      v-if="draft && (dirty || noteId !== undefined)"
      class="editor__secondary"
    >
      <Btn
        v-if="dirty"
        :disabled="locked"
        @click="confirmCancelEditing"
      >
        Отбросить изменения
      </Btn>
      <Btn
        v-if="noteId !== undefined"
        type="critical"
        :disabled="locked"
        @click="confirmDeleteNote"
      >
        Удалить заметку
      </Btn>
    </footer>
  </div>
</template>

<script setup lang="ts">
import type { LocationQueryRaw } from 'vue-router'
import NoteItem from '~/components/NoteItem.vue'
import Btn from '~/components/buttons/Btn.vue'
import { useConfirmDialog } from '~/composables/useConfirmDialog'
import { useEditorHistoryShortcuts } from '~/composables/useEditorHistoryShortcuts'
import { useEditorSession } from '~/composables/useEditorSession'

definePageMeta({
  async middleware(to) {
    const { id } = to.query
    if (id === undefined) return

    const { isHydrating, payload } = useNuxtApp()
    if (import.meta.client && isHydrating && payload.serverRendered) return

    if (typeof id !== 'string' || !/^\d+$/.test(id) || Number(id) < 1 || Number(id) > 2_147_483_647) {
      return createError({ statusCode: 404, statusMessage: 'Note not found', fatal: true })
    }

    try {
      await useRequestFetch()(`/api/note/${Number(id)}`)
    }
    catch (error) {
      if (error && typeof error === 'object' && 'statusCode' in error && error.statusCode === 404) {
        return createError({ statusCode: 404, statusMessage: 'Note not found', fatal: true })
      }
    }
  },
})

const route = useRoute()
const nuxtApp = useNuxtApp()
const router = useRouter()
const notificationStore = useNotificationsStore()
const editor = useTemplateRef('editor')
const { isOpen: dialogOpen, open: openConfirmation, close: closeConfirmation } = useConfirmDialog()
const recoveryDialog = useConfirmDialog()
const leaveDialog = useConfirmDialog()
const actionError = ref('')

const target = computed(() => {
  const { id, draftId } = route.query
  if (id === undefined) {
    if (typeof draftId === 'string' && draftId.length) return { key: `draft:${draftId}` }
    return 'new'
  }
  const noteId = Number(id)
  if (typeof id !== 'string' || !/^\d+$/.test(id) || !Number.isSafeInteger(noteId) || noteId < 1) return 'invalid'
  return { key: `note:${noteId}`, id: noteId }
})

const openError = 'Не удалось открыть сессию заметки.'
function leaveEditor() {
  void router.replace('/').catch(() => notificationStore.notify('error', 'Не удалось открыть главную страницу.'))
}

const {
  draft, noteId, isLoading, loadFailed, writable, locked, canUndo, canRedo, pendingHistory,
  dirty, draftStored, storageError, saving, connectionLost, interruptedDraft, retry,
  editDraft, travel, finishText, cancelEditing, saveNote, deleteNote, recoveryOpen, resolveRecovery,
} = useEditorSession(target, {
  onNewDraft() {
    return router.replace({ query: { ...route.query, draftId: crypto.randomUUID() } })
  },
  onCreated(id) {
    const query: LocationQueryRaw = { ...route.query, id: String(id) }
    delete query.draftId
    void router.replace({ query }).catch(() => notificationStore.notify('error', 'Не удалось обновить адрес заметки.'))
  },
  onDeleted: leaveEditor,
  onCancelled: leaveEditor,
  onNotFound() {
    nuxtApp.runWithContext(() => showError({ statusCode: 404, statusMessage: 'Note not found' }))
  },
  onSuccess(action) {
    actionError.value = ''
    const messages = { create: 'Заметка создана.', update: 'Изменения сохранены.', delete: 'Заметка удалена.' }
    notificationStore.notify('success', messages[action])
  },
  onError(action) {
    const messages = {
      open: openError,
      create: 'Не удалось создать заметку.',
      update: 'Не удалось сохранить изменения.',
      save: 'Не удалось сохранить заметку.',
      delete: 'Не удалось удалить заметку.',
    }
    if (action !== 'open') actionError.value = messages[action]
  },
})

const pageTitle = computed(() => route.query.id === undefined && noteId.value === undefined
  ? 'Создание заметки'
  : 'Редактирование заметки')
useHead({ title: pageTitle })

const status = computed(() => {
  if (connectionLost.value) return 'Связь с редактором прервана.'
  if (saving.value) return 'Выполняется операция…'
  if (!writable.value) return 'Ожидание права редактирования…'
  if (draftStored.value) return 'Черновик сохранён на устройстве.'
  if (dirty.value) return 'Есть несохранённые изменения.'
  return noteId.value === undefined ? '' : 'Заметка сохранена.'
})

const interruptedText = computed(() => {
  const copy = interruptedDraft.value?.draft
  return copy ? [copy.title, ...copy.items.map(item => `[${item.checked ? '×' : ' '}] ${item.text}`)].join('\n') : ''
})

function save() {
  actionError.value = ''
  void saveNote()
}

let allowedDestination: string | undefined
onBeforeRouteLeave((to) => {
  if (allowedDestination === to.fullPath) {
    allowedDestination = undefined
    return
  }
  if (!dirty.value && !interruptedDraft.value) return
  leaveDialog.open({
    message: 'Выйти из редактора? Изменения останутся на устройстве, если браузеру удалось записать черновик.',
    confirmText: 'Выйти к заметкам',
    cancelText: 'Продолжить редактирование',
    confirmAction: async () => {
      allowedDestination = to.fullPath
      try {
        await router.push(to.fullPath)
      }
      finally {
        allowedDestination = undefined
      }
    },
  })
  return false
})

watch([writable, isLoading], ([canWrite, loading]) => {
  if (!canWrite || loading) closeConfirmation()
}, { flush: 'sync' })

watch(recoveryOpen, (open) => {
  if (!open) {
    recoveryDialog.close()
    return
  }

  recoveryDialog.open({
    message: 'Восстановить несохранённый черновик этой заметки?',
    confirmText: 'Восстановить',
    cancelText: 'Удалить черновик',
    requireChoice: true,
    closeOnAnswer: false,
    confirmAction: () => resolveRecovery(true),
    cancelAction: () => resolveRecovery(false),
  })
}, { flush: 'sync' })

useEditorHistoryShortcuts(editor, dialogOpen, travel)

function confirmDeleteNote() {
  openConfirmation({
    message: 'Удалить эту заметку?',
    confirmText: 'Удалить заметку',
    cancelText: 'Оставить заметку',
    critical: true,
    confirmAction: deleteNote,
  })
}

function confirmCancelEditing() {
  openConfirmation({
    message: 'Отбросить несохранённые изменения этой заметки?',
    confirmText: 'Отбросить изменения',
    cancelText: 'Продолжить редактирование',
    critical: true,
    confirmAction: cancelEditing,
  })
}
</script>

<style scoped>
.editor {
  max-inline-size: 48rem;
  margin-inline: auto;
}

.editor__back {
  display: inline-flex;
  align-items: center;
  min-block-size: 2.75rem;
}

.editor__title {
  margin: 0.5rem 0 1rem;
  font-size: clamp(1.5rem, 4vw, 2rem);
}

.editor__controls,
.editor__history,
.editor__secondary {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.editor__controls {
  margin-block-end: 1rem;
}

.editor__fields {
  min-width: 0;
  margin: 0;
  padding: clamp(0.5rem, 3vw, 1.25rem);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface);
}

.editor__status {
  color: var(--muted);
}

.editor__error {
  color: var(--danger);
}

.editor__secondary {
  margin-block-start: 1rem;
}

.editor__copy {
  margin-block-start: 1rem;
}

.editor__copy textarea {
  display: block;
  inline-size: 100%;
  margin-block-start: 0.5rem;
  padding: 0.5rem;
  resize: vertical;
}
</style>
