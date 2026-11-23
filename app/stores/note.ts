import type { Note } from '~~/shared/types/note'

export const useNoteStore = defineStore('note', () => {
  const notesList = ref<Note[]>([])
  const item = ref<Note>()

  const getNotesList = computed(() => notesList.value)
  const getNoteItem = computed(() => item.value)

  async function fetchNotesList() {
    const { data, error } = await useFetch<Note[]>('/api/note')
    if (!error.value && data.value) {
      notesList.value = data.value
    }
    else throw error.value ?? 'Не удалось получить список TODOшек'
  }

  async function createNote(note: Omit<Note, 'id'>) {
    const { data, error } = await useFetch<Note>(`/api/note`, {
      method: 'POST',
      body: note,
    })

    if (!error.value && data.value) {
      item.value = data.value
    }
    else throw error.value ?? 'Не удалось создать TODOшку'
  }

  async function updateNote(note: Note) {
    const { data, error } = await useFetch<Note>(`/api/note`, {
      method: 'PUT',
      body: note,
    })

    if (!error.value && data.value) {
      item.value = data.value
    }
    else throw error.value ?? 'Не удалось обновить TODOшку'
  }

  async function getNote(id: Pick<Note, 'id'>) {
    const { data, error } = await useFetch<Note>(`/api/note/${id}`)
    if (!error.value && data.value) {
      return data.value
    }
    else throw error.value ?? 'Не удалось получить TODOшку'
  }

  async function deleteNote(id: Pick<Note, 'id'>): Promise<Note> {
    const { data, error } = await useFetch<Note>(`/api/note/${id}`, {
      method: 'DELETE',
    })
    if (!error.value && data.value) {
      return data.value
    }
    else throw error.value ?? 'Не удалось удалить TODOшку'
  }

  return {
    item: getNoteItem,
    list: getNotesList,
    createNote,
    fetchNotesList,
    updateNote,
    deleteNote,
    getNote,
  } as const
})
