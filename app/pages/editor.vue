<template>
  <div
    ref="editor"
    class="editor"
  >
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
        :disabled="locked || !canUndo || pendingHistory > 0"
        aria-keyshortcuts="Control+Z"
        title="Отменить изменение (Ctrl+Z)"
        @click="!dialogOpen && travel('undo')"
      >
        Отменить изменение
      </Btn>
      <Btn
        :disabled="locked || !canRedo || pendingHistory > 0"
        aria-keyshortcuts="Control+Shift+Z"
        title="Повторить изменение (Ctrl+Shift+Z)"
        @click="!dialogOpen && travel('redo')"
      >
        Повторить изменение
      </Btn>
      <Btn
        :disabled="locked && !loadFailed"
        @click="confirmCancelEditing"
      >
        Отменить редактирование
      </Btn>
      <Btn
        v-if="noteId !== undefined"
        type="critical"
        :disabled="locked"
        @click="confirmDeleteNote"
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
    <p v-else-if="loadFailed">
      {{ openError }}
    </p>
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
      v-if="draft && !writable"
      role="status"
    >
      {{ workerBusy ? 'Выполняется запрос…' : 'Ожидание права редактирования…' }}
    </p>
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
  draft, noteId, isLoading, loadFailed, writable, workerBusy, locked, canUndo, canRedo, pendingHistory,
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
      storage: 'Не удалось прочитать или сохранить локальный черновик.',
    }
    notificationStore.notify('error', messages[action])
  },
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
    confirmAction: deleteNote,
  })
}

function confirmCancelEditing() {
  openConfirmation({
    message: loadFailed.value ? 'Выйти из редактора?' : 'Отбросить несохранённые изменения этой заметки во всех вкладках?',
    confirmAction: cancelEditing,
  })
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
