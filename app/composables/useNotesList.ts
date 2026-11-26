import type { Note } from '~~/shared/types/note'
import { deleteNoteFromList } from '~/utils/connect-editor'
import { useDraftStorage } from './useDraftStorage'

/** Загружает список заметок при открытии страницы и отслеживает удаление каждой заметки по ID. */
export function useNotesList() {
  const noteStore = useNoteStore()
  const notificationStore = useNotificationsStore()
  const storage = useDraftStorage(() => notificationStore.notify('error', 'Не удалось удалить локальный черновик.'))
  const { list } = storeToRefs(noteStore)
  const loadState = ref<'loading' | 'ready' | 'error'>('loading')
  const deletingIds = reactive(new Set<Note['id']>())

  async function load() {
    loadState.value = 'loading'
    try {
      await noteStore.fetchNotesList()
      loadState.value = 'ready'
    }
    catch {
      loadState.value = 'error'
    }
  }

  onMounted(load)

  /** Удаляет заметку и сообщает пользователю результат запроса. */
  async function remove(id: Note['id']) {
    // Пока запрос выполняется, повторный клик по той же заметке пропускаем.
    if (deletingIds.has(id)) return
    deletingIds.add(id)
    try {
      const deleted = await deleteNoteFromList(id)
      if (deleted) noteStore.recordDeleted(deleted)
      else await noteStore.deleteNote(id)
      storage.removeDeleted(id)
      notificationStore.notify('success', 'Заметка удалена.')
    }
    catch {
      notificationStore.notify('error', 'Не удалось удалить заметку.')
    }
    finally {
      // После ошибки пользователь может повторить удаление.
      deletingIds.delete(id)
    }
  }

  return { list, loadState, deletingIds, load, remove }
}
