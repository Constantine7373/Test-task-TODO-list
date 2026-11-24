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

  &__add {
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }

  &__item-status {
    flex-shrink: 0;
  }
}
</style>
