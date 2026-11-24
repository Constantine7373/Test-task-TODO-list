<template>
  <div class="editor">
    <h2 class="editor__title">
      Редактирование заметки
    </h2>
    <div class="editor__controls">
      <Btn @click="saveNote">
        {{ model?.id ? 'Сохранить' : 'Создать' }}
      </Btn>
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
import { useNotificationsStore } from '~/stores/notifications'

const noteStore = useNoteStore()
const notificationStore = useNotificationsStore()

const route = useRoute()
const model = route.query?.id ? ref(route.params) : ref()

async function saveNote() {
  const note = model.value
  if (!note) return

  const isExistingNote = Boolean(note.id)

  try {
    if (isExistingNote) {
      await noteStore.updateNote(note)
    }
    else {
      await noteStore.createNote(note)
    }
    notificationStore.notify('success', isExistingNote ? 'Изменения сохранены.' : 'Заметка создана.')
  }
  catch {
    notificationStore.notify('error', isExistingNote ? 'Не удалось сохранить изменения.' : 'Не удалось создать заметку.')
  }
}
</script>
