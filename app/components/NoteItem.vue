<template>
  <div class="note">
    <template v-if="model">
      <input v-model="model.title" class="note__title" type="text" placeholder="Введите заголовок">

      <ul class="note__checklist checklist">
        <li v-for="(item, index) in model.items" :key="index" class="checklist__item">
          <input v-model="item.checked" :checked="item.checked" type="checkbox" class="checklist__item-status">
          <input v-model="item.text" type="text">
        </li>
        <li class="checklist__add" @click="addLine">+ Новый пункт</li>
      </ul>
    </template>
  </div>
</template>

<script setup lang="ts">
import type { NoteProps } from '~~/shared/types/note';

const props = defineProps<NoteProps>()
const model = reactive<NoteProps>(toRaw(props))

function addLine() {
  model.items.push({
    checked: false,
    text: ''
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
    cursor: pointer;
  }

  &__item-status {
    flex-shrink: 0;
  }
}
</style>