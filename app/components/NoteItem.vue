<template>
  <div class="note">
    <EditorTextInput
      :value="model.title"
      :readonly="historyPending"
      class="note__title"
      placeholder="Введите заголовок"
      aria-label="Заголовок заметки"
      @edit="emit('edit', { type: 'title', delta: $event })"
    />

    <ul class="note__checklist checklist">
      <li
        v-for="(item, index) in model.items"
        :key="item.key"
        class="checklist__item"
      >
        <input
          :checked="item.checked"
          :disabled="historyPending"
          type="checkbox"
          class="checklist__item-status"
          :aria-label="`Отметить пункт ${index + 1}`"
          @change="emit('edit', { type: 'checked', key: item.key, value: ($event.target as HTMLInputElement).checked })"
        >
        <EditorTextInput
          :value="item.text"
          :readonly="historyPending"
          :aria-label="`Текст пункта ${index + 1}`"
          @edit="emit('edit', { type: 'text', key: item.key, delta: $event })"
        />
        <button
          class="checklist__remove"
          :disabled="historyPending"
          type="button"
          :aria-label="`Удалить пункт ${index + 1}`"
          title="Удалить пункт"
          @click="emit('edit', { type: 'remove', key: item.key })"
        >
          ×
        </button>
      </li>
      <li>
        <button
          class="checklist__add"
          :disabled="historyPending"
          type="button"
          @click="addLine"
        >
          + Новый пункт
        </button>
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import type { EditorDraft, EditorEdit } from '~/utils/editor-session'

defineProps<{ model: EditorDraft, historyPending: boolean }>()
const emit = defineEmits<{ edit: [edit: EditorEdit] }>()

function addLine() {
  emit('edit', { type: 'add', item: { key: crypto.randomUUID(), checked: false, text: '' } })
}
</script>

<style lang="scss">
.note {
  &__title {
    border: none;
    border-bottom: 1px solid lightgray;
    padding: 2px;
  }
}
.checklist {
  list-style: none;
  padding: 0;

  &__item {
    display: flex;
    align-items: center;
    gap: 4px;
  }

  &__add,
  &__remove {
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }

  &__remove {
    flex-shrink: 0;
    width: 1.75rem;
    height: 1.75rem;
    border-radius: 0.25rem;
    color: #b91c1c;
    font-size: 1.25rem;
  }

  &__remove:hover,
  &__remove:focus-visible {
    background: #b91c1c14;
  }

  &__item-status {
    flex-shrink: 0;
  }
}
</style>
