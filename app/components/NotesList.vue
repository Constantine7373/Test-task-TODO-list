<template>
  <p
    v-if="loadState === 'loading' && !list.length"
    role="status"
  >
    Загрузка заметок…
  </p>
  <p v-else-if="loadState === 'ready' && !list.length">
    Пока нет заметок.
  </p>
  <p v-else-if="loadState === 'error' && !list.length">
    Не удалось загрузить список заметок.
  </p>
  <ul
    v-if="list.length"
    class="list"
  >
    <li
      v-for="note in list"
      :key="note.id"
      class="list__item"
    >
      <div class="list__header">
        <h2 class="list__title">
          {{ note.title.trim() || 'Без заголовка' }}
        </h2>
        <div class="list__actions">
          <Btn
            :to="{ path: '/editor', query: { id: String(note.id) } }"
            class="list__action"
            aria-label="Изменить заметку"
            title="Изменить"
          >
            <svg
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path d="M14 6l4 4M4 20l4.5-1 11-11a2.83 2.83 0 0 0-4-4l-11 11L4 20Z" />
            </svg>
          </Btn>
          <Btn
            type="critical"
            class="list__action"
            aria-label="Удалить заметку"
            title="Удалить"
            :disabled="deletingIds.has(note.id)"
            @click="noteToDelete = note"
          >
            <svg
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path d="M3 6h18m-2 0-1 14H6L5 6m4 0V3h6v3m-5 4v6m4-6v6" />
            </svg>
          </Btn>
        </div>
      </div>
      <ul
        v-if="note.items.length"
        class="list__preview"
      >
        <li
          v-for="(item, index) in note.items.slice(0, previewLimit)"
          :key="index"
        >
          <label class="list__task">
            <input
              type="checkbox"
              :checked="item.checked"
              disabled
            >
            {{ item.text }}
          </label>
        </li>
      </ul>
      <p
        v-if="note.items.length > previewLimit"
        class="list__remaining"
      >
        Других пунктов — {{ note.items.length - previewLimit }}
      </p>
    </li>
  </ul>
  <ConfirmDialog
    :model-value="noteToDelete !== undefined"
    :message="`Удалить заметку «${noteToDelete?.title.trim() || 'Без заголовка'}»?`"
    :confirm-action="deleteNote"
    @update:model-value="noteToDelete = undefined"
  />
</template>

<script setup lang="ts">
import type { Note } from '~~/shared/types/note'
import ConfirmDialog from '~/components/ConfirmDialog.vue'
import Btn from '~/components/buttons/Btn.vue'
import { useNoteStore } from '~/stores/note'
import { useNotificationsStore } from '~/stores/notifications'

const noteStore = useNoteStore()
const notificationStore = useNotificationsStore()
const { list } = storeToRefs(noteStore)
const previewLimit = 3
const loadState = ref<'loading' | 'ready' | 'error'>('loading')
const deletingIds = reactive(new Set<Note['id']>())
const noteToDelete = shallowRef<Note>()

onMounted(async () => {
  try {
    await noteStore.fetchNotesList()
    loadState.value = 'ready'
  }
  catch {
    loadState.value = 'error'
    notificationStore.notify('error', 'Не удалось загрузить список заметок.')
  }
})

async function deleteNote() {
  const id = noteToDelete.value?.id
  if (id === undefined) return
  if (deletingIds.has(id)) return

  deletingIds.add(id)
  try {
    await noteStore.deleteNote(id)
    notificationStore.notify('success', 'Заметка удалена.')
  }
  catch {
    notificationStore.notify('error', 'Не удалось удалить заметку.')
  }
  finally {
    deletingIds.delete(id)
  }
}
</script>

<style scoped lang="scss">
.list {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr));
  gap: 1rem;
  margin-top: 2rem;
  padding: 0;
  list-style: none;

  &__item {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    min-width: 0;
    padding: 1rem;
    border: 1px solid lightgray;
    border-radius: 0.5rem;
    overflow-wrap: anywhere;
  }

  &__title,
  &__remaining,
  &__preview {
    margin: 0;
  }

  &__header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 0.5rem;
  }

  &__preview {
    padding: 0;
    list-style: none;
  }

  &__task {
    display: flex;
    align-items: baseline;
    gap: 0.5rem;
  }

  &__actions {
    display: flex;
    flex-shrink: 0;
    gap: 0.25rem;
  }

  &__action {
    display: inline-grid;
    width: 2rem;
    height: 2rem;
    padding: 0;
    place-items: center;
    border: 0;
    cursor: pointer;

    svg {
      width: 1.125rem;
      height: 1.125rem;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.75;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    &:hover,
    &:focus-visible {
      background: #0001;
    }

    &:disabled {
      opacity: 0.5;
      cursor: default;
    }
  }
}

@media (hover: hover) and (pointer: fine) {
  .list__actions {
    opacity: 0;
    pointer-events: none;
  }

  .list__item:hover .list__actions,
  .list__actions:has(:focus-visible) {
    opacity: 1;
    pointer-events: auto;
  }
}
</style>
