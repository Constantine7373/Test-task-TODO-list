<template>
  <div>
    <header class="notes-header">
      <h1>Заметки</h1>
      <Btn
        to="/editor"
        type="primary"
      >
        Создать заметку
      </Btn>
    </header>
    <NotesList />
  </div>
</template>

<script setup lang="ts">
import Btn from '~/components/buttons/Btn.vue'
import NotesList from '~/components/NotesList.vue'

useHead({ title: 'Заметки' })
</script>

<style scoped>
.notes-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

h1 {
  margin: 0;
}
</style>
