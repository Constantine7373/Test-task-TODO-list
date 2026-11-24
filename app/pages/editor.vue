<template>
  <div class="editor">
    <h2 class="editor__title">
      {{ route.query.id === undefined && noteId === undefined ? 'Создание заметки' : 'Редактирование заметки' }}
    </h2>
    <div class="editor__controls">
      <Btn
        :disabled="!draft || isSaving"
        @click="saveNote"
      >
        {{ noteId === undefined ? 'Создать' : 'Сохранить' }}
      </Btn>
      <Btn type="critical">
        Отменить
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
    <NoteItem
      v-else-if="draft"
      v-model="draft"
      class="editor__note"
    />
  </div>
</template>

<script setup lang="ts">
import type { Note, NoteDraft } from '~~/shared/types/note'
import NoteItem from '~/components/NoteItem.vue'
import Btn from '~/components/buttons/Btn.vue'
import { useNotificationsStore } from '~/stores/notifications'

const noteStore = useNoteStore()
const notificationStore = useNotificationsStore()

const route = useRoute()
const router = useRouter()
const draft = ref<NoteDraft>()
const noteId = ref<Note['id']>()
const isLoading = ref(true)
const isSaving = ref(false)
const loadError = ref('')

onMounted(() => {
  watch(() => route.query.id, async (rawId, _, onCleanup) => {
    if (noteId.value !== undefined && rawId === String(noteId.value)) return

    noteId.value = undefined
    loadError.value = ''

    if (rawId === undefined) {
      draft.value = { title: '', items: [] }
      isLoading.value = false
      return
    }

    draft.value = undefined
    isLoading.value = true

    let active = true
    onCleanup(() => {
      active = false
    })

    try {
      const id = typeof rawId === 'string' && /^\d+$/.test(rawId) ? Number(rawId) : NaN
      if (!Number.isSafeInteger(id) || id < 1) {
        throw new Error('Invalid note ID')
      }

      const note = await noteStore.getNote(id)
      if (!active) return

      noteId.value = note.id
      draft.value = { title: note.title, items: note.items.map(item => ({ ...item })) }
    }
    catch {
      if (!active) return

      loadError.value = 'Не удалось загрузить заметку.'
      notificationStore.notify('error', loadError.value)
    }
    finally {
      if (active) isLoading.value = false
    }
  }, { immediate: true })
})

async function saveNote() {
  const currentDraft = draft.value
  if (!currentDraft || isSaving.value) return

  const id = noteId.value
  const currentRoute = router.currentRoute.value
  isSaving.value = true

  try {
    const saved = id === undefined
      ? await noteStore.createNote(currentDraft)
      : await noteStore.updateNote({ ...currentDraft, id })

    if (id === undefined && draft.value === currentDraft && router.currentRoute.value === currentRoute) {
      noteId.value = saved.id
      await router.replace({ query: { ...route.query, id: String(saved.id) } }).catch(() => {
        notificationStore.notify('error', 'Не удалось обновить адрес заметки.')
      })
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
</script>
