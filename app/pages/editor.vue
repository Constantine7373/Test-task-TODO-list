<template>
  <div class="editor">
    <h2 class="editor__title">
      Редактирование заметки
    </h2>
    <div class="editor__controls">
      <Btn>Сохранить</Btn>
      <Btn type="critical">
        Отменить
      </Btn>
    </div>
    <NoteItem
      v-model="model"
      class="editor__note"
    />
  </div>
</template>

<script setup lang="ts">
import NoteItem from '~/components/NoteItem.vue'
import Btn from '~/components/buttons/Btn.vue'

const route = useRoute()

const model = route.query?.id ? ref(route.params) : ref()
</script>
