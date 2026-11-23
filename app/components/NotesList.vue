<template>
  <ul class="list">
    <li
      v-for="note in list"
      :key="note.id"
      class="list__item"
    >
      <NoteItem
        v-bind="note"
        style="pointer-events: none"
      />
    </li>
  </ul>
</template>

<script setup lang="ts">
import NoteItem from './NoteItem.vue'
import { useNoteStore } from '~/stores/note.ts'

const noteStore = useNoteStore()
const { list } = storeToRefs(noteStore)

onMounted(() => {
  noteStore.fetchNotesList()
})
</script>

<style lang="scss">
.list {
  display: grid;
  grid-template-columns: repeat(autofit, minmax(1fr, 100px));
  gap: 20px;
  margin-top: 2rem;
  padding: 10px;
  list-style: none;

  &__item {
    padding: 0;
    margin: 0;
  }
}
</style>
