export const noteSchemaVersion = 1

interface NoteCheckListItem {
  text: string
  checked: boolean
}

export interface NoteDraft {
  title: string
  items: NoteCheckListItem[]
}

export interface Note extends NoteDraft {
  id: number
  schemaVersion: number
}
