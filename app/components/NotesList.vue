<template>
  <ul class="list">
    <li v-for="note in notes" :key="note.id" class="list__item">
      <NotesList v-bind="note" style="pointer-events: none"/>
    </li>
  </ul>
</template>

<script setup lang="ts">
import type { NoteProps } from '~~/shared/types/note.ts';
import NotesList from './NoteItem.vue';

const notes = useFetch<NoteProps[]>('/api/notes').data.value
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