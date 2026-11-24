<template>
  <ul class="list">
    <li
      v-for="note in list"
      :key="note.id"
      class="list__item"
    >
      <NoteItem
        :model-value="note"
        style="pointer-events: none"
      />
    </li>
  </ul>
</template>

<script setup lang="ts">
import NoteItem from './NoteItem.vue'
import { useNoteStore } from '~/stores/note.ts'
import { useNotificationsStore } from '~/stores/notifications'

const noteStore = useNoteStore()
const notificationStore = useNotificationsStore()
const { list } = storeToRefs(noteStore)

onMounted(async () => {
  try {
    await noteStore.fetchNotesList()
  }
  catch {
    notificationStore.notify('error', 'Не удалось загрузить список заметок.')
  }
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
