<template>
  <div class="note">
    <label
      class="note__label"
      :for="titleId"
    >Заголовок</label>
    <EditorTextInput
      :id="titleId"
      :value="model.title"
      :readonly="historyPending"
      class="note__title"
      placeholder="Введите заголовок"
      @edit="emit('edit', { type: 'title', delta: $event })"
    />

    <ul
      ref="checklist"
      class="note__checklist checklist"
    >
      <li
        v-for="(item, index) in model.items"
        :key="item.key"
        class="checklist__item"
      >
        <label class="checklist__item-status">
          <input
            :checked="item.checked"
            :disabled="historyPending"
            type="checkbox"
            :aria-label="`Выполнен пункт ${index + 1}`"
            @change="emit('edit', { type: 'checked', key: item.key, value: ($event.target as HTMLInputElement).checked })"
          >
        </label>
        <EditorTextInput
          :value="item.text"
          :readonly="historyPending"
          class="checklist__text"
          :aria-label="`Текст пункта ${index + 1}`"
          @edit="emit('edit', { type: 'text', key: item.key, delta: $event })"
        />
        <button
          class="checklist__remove"
          :disabled="historyPending"
          type="button"
          :aria-label="`Удалить пункт ${index + 1}`"
          title="Удалить пункт"
          @click="removeLine(item.key, index)"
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

const props = defineProps<{ model: EditorDraft, historyPending: boolean }>()
const emit = defineEmits<{ edit: [edit: EditorEdit] }>()
const titleId = useId()
const checklist = useTemplateRef('checklist')

async function addLine() {
  const index = props.model.items.length
  emit('edit', { type: 'add', item: { key: crypto.randomUUID(), checked: false, text: '' } })
  await focusLine(index)
}

async function removeLine(key: string, index: number) {
  emit('edit', { type: 'remove', key })
  await focusLine(Math.min(index, props.model.items.length - 1))
}

async function focusLine(index: number) {
  await nextTick()
  const list = checklist.value
  const input = list?.querySelectorAll<HTMLInputElement>('.checklist__text')[index]
  const target = input ?? list?.querySelector<HTMLButtonElement>('.checklist__add')
  target?.focus()
}
</script>

<style scoped lang="scss">
.note {
  &__label {
    display: block;
    margin-block-end: 0.375rem;
    font-weight: 600;
  }
}

.note__title,
.checklist__text {
  min-inline-size: 0;
  inline-size: 100%;
  min-block-size: 2.75rem;
  padding: 0.5rem 0.625rem;
  border: 1px solid var(--border);
  border-radius: 0.5rem;
  color: var(--text);
  background: var(--surface);
}

.checklist {
  list-style: none;
  padding: 0;

  &__item {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    gap: 0.375rem;
    margin-block-end: 0.5rem;
  }

  &__add,
  &__remove {
    padding: 0 0.5rem;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    cursor: pointer;
    min-inline-size: 2.75rem;
    min-block-size: 2.75rem;
    border-radius: 0.5rem;

    &:disabled {
      cursor: default;
      opacity: 0.65;
    }
  }

  &__remove {
    color: var(--danger);
    font-size: 1.25rem;
  }

  &__remove:hover,
  &__remove:focus-visible {
    background: #b91c1c14;
  }

  &__item-status {
    display: grid;
    place-items: center;
    inline-size: 2.75rem;
    block-size: 2.75rem;
    cursor: pointer;

    input {
      inline-size: 1.125rem;
      block-size: 1.125rem;
      margin: 0;
      accent-color: var(--accent);
    }
  }
}
</style>
