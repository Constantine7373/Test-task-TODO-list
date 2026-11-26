import type { Note } from '~~/shared/types/note'

export function useNotesList() {
  const noteStore = useNoteStore()
  const notificationStore = useNotificationsStore()
  const { list } = storeToRefs(noteStore)
  const loadState = ref<'loading' | 'ready' | 'error'>('loading')
  const deletingIds = reactive(new Set<Note['id']>())

  onMounted(async () => {
    try {
      await noteStore.fetchNotesList()
      loadState.value = 'ready'
    }
    catch {
      loadState.value = 'error'
      notificationStore.notify('error', 'Не удалось загрузить список заметок.')
    }
  })

  async function remove(id: Note['id']) {
    if (deletingIds.has(id)) return
    deletingIds.add(id)
    try {
      await noteStore.deleteNote(id)
      notificationStore.notify('success', 'Заметка удалена.')
    }
    catch {
      notificationStore.notify('error', 'Не удалось удалить заметку.')
    }
    finally {
      deletingIds.delete(id)
    }
  }

  return { list, loadState, deletingIds, remove }
}
