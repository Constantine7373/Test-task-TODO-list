<template>
  <div>
    <h1>Заметки</h1>
    <Btn to="/editor">
      Создать заметку
    </Btn>
    <NotesList />
  </div>
</template>

<script setup lang="ts">
import Btn from '~/components/buttons/Btn.vue'
import NotesList from '~/components/NotesList.vue'
</script>
