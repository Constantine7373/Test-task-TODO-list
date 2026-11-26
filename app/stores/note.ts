import type { Note, NoteDraft } from '~~/shared/types/note'

export const useNoteStore = defineStore('note', () => {
  const notesList = ref<Note[]>([])
  const item = ref<Note>()

  const getNotesList = computed(() => notesList.value)
  const getNoteItem = computed(() => item.value)
  let pendingListOperation: Promise<unknown> = Promise.resolve()

  function runListOperation<T>(operation: () => Promise<T>): Promise<T> {
    const result = pendingListOperation.then(operation)
    pendingListOperation = result.catch(() => {})
    return result
  }

  function fetchNotesList() {
    return runListOperation(async () => {
      notesList.value = await $fetch<Note[]>('/api/note')
    })
  }

  function recordSaved(saved: Note) {
    item.value = saved
    notesList.value = [...notesList.value.filter(note => note.id !== saved.id), saved]
      .sort((first, second) => first.id - second.id)
  }

  function recordDeleted(deleted: Note) {
    notesList.value = notesList.value.filter(note => note.id !== deleted.id)
    if (item.value?.id === deleted.id) item.value = undefined
  }

  function saveNote({ title, items }: NoteDraft, id?: Note['id']) {
    const body = { title, items: items.map(({ text, checked }) => ({ text, checked })) }
    const isNewNote = id === undefined
    const url = isNewNote ? '/api/note' : `/api/note/${id}`

    return runListOperation(async () => {
      const saved = await $fetch<Note>(url, {
        method: isNewNote ? 'POST' : 'PUT',
        body,
      })
      recordSaved(saved)
      return saved
    })
  }

  function createNote(draft: NoteDraft) {
    return saveNote(draft)
  }

  function updateNote(note: NoteDraft & Pick<Note, 'id'>) {
    return saveNote(note, note.id)
  }

  function getNote(id: Note['id']) {
    return $fetch<Note>(`/api/note/${id}`)
  }

  function deleteNote(id: Note['id']) {
    return runListOperation(async () => {
      const deleted = await $fetch<Note>(`/api/note/${id}`, {
        method: 'DELETE',
      })
      recordDeleted(deleted)
      return deleted
    })
  }

  return {
    item: getNoteItem,
    list: getNotesList,
    createNote,
    fetchNotesList,
    updateNote,
    deleteNote,
    recordSaved,
    recordDeleted,
    getNote,
  } as const
})
