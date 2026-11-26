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
  <div
    v-else-if="loadState === 'error'"
    class="list-error"
  >
    <p role="status">
      Не удалось загрузить список заметок.
    </p>
    <Btn @click="load">
      Повторить загрузку
    </Btn>
  </div>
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
          <NuxtLink :to="{ path: '/editor', query: { id: String(note.id) } }">
            {{ note.title.trim() || 'Без заголовка' }}
          </NuxtLink>
        </h2>
        <div class="list__actions">
          <Btn
            type="critical"
            class="list__action"
            :aria-label="`Удалить заметку «${note.title.trim() || 'Без заголовка'}»`"
            title="Удалить"
            :disabled="deletingIds.has(note.id)"
            @click="confirmDeleteNote(note)"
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
          <span class="list__task">
            <span aria-hidden="true">{{ item.checked ? '✓' : '○' }}</span>
            <span class="visually-hidden">{{ item.checked ? 'Выполнено: ' : 'Не выполнено: ' }}</span>
            <span>{{ item.text }}</span>
          </span>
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
</template>

<script setup lang="ts">
import type { Note } from '~~/shared/types/note'
import Btn from '~/components/buttons/Btn.vue'
import { useConfirmDialog } from '~/composables/useConfirmDialog'
import { useNotesList } from '~/composables/useNotesList'

const { list, loadState, deletingIds, load, remove } = useNotesList()
const previewLimit = 3
const { open: openConfirmation } = useConfirmDialog()

function confirmDeleteNote(note: Note) {
  openConfirmation({
    message: `Удалить заметку «${note.title.trim() || 'Без заголовка'}»?`,
    confirmText: 'Удалить заметку',
    cancelText: 'Оставить заметку',
    critical: true,
    confirmAction: () => remove(note.id),
  })
}
</script>

<style scoped lang="scss">
.list {
  display: grid;
  grid-template-columns: 1fr;
  gap: 1rem;
  margin-top: 1.5rem;
  padding: 0;
  list-style: none;

  &__item {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    min-width: 0;
    padding: 1rem;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--surface);
    overflow-wrap: anywhere;
  }

  &__title,
  &__remaining,
  &__preview {
    margin: 0;
  }

  &__title {
    min-inline-size: 0;
    font-size: 1.125rem;
  }

  &__remaining {
    color: var(--muted);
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
    width: 2.75rem;
    height: 2.75rem;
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

@supports (grid-template-columns: repeat(auto-fill, minmax(min(100%, 16rem), 1fr))) {
  .list {
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 16rem), 1fr));
  }
}

.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}

.list-error p {
  margin-block-end: 0.5rem;
}
</style>
