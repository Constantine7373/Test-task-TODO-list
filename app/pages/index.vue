<template>
  <div>
    <h1>Заметки</h1>
    <NuxtLink to="/editor"><Btn>Создать заметку</Btn></NuxtLink>
    <NotesList />
  </div>
</template>

<script setup lang="ts">
import Btn from '~/components/buttons/Btn.vue';
import NotesList from '~/components/NotesList.vue';
</script>