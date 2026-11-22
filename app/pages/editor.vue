<template>
  <NoteItem v-bind="model" />
</template>

<script setup lang="ts">
import NoteItem from '~/components/NoteItem.vue';

const model = defineModel<NoteProps>({ default: () => ({
  title: '',
  items: []
})})

</script>