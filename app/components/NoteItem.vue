<template>
  <div class="note">
    <input
      v-model="model.title"
      class="note__title"
      type="text"
      placeholder="Введите заголовок"
      aria-label="Заголовок заметки"
    >

    <ul class="note__checklist checklist">
      <li
        v-for="(item, index) in model.items"
        :key="index"
        class="checklist__item"
      >
        <input
          v-model="item.checked"
          type="checkbox"
          class="checklist__item-status"
          :aria-label="`Отметить пункт ${index + 1}`"
        >
        <input
          v-model="item.text"
          type="text"
          :aria-label="`Текст пункта ${index + 1}`"
        >
        <button
          class="checklist__remove"
          type="button"
          :aria-label="`Удалить пункт ${index + 1}`"
          title="Удалить пункт"
          @click="removeLine(index)"
        >
          ×
        </button>
      </li>
      <li>
        <button
          class="checklist__add"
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
import type { NoteDraft } from '~~/shared/types/note'

const model = defineModel<NoteDraft>({ required: true })

function addLine() {
  model.value.items.push({
    checked: false,
    text: '',
  })
}

function removeLine(index: number) {
  model.value.items.splice(index, 1)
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
