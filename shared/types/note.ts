interface NoteCheckListItem {
  text: string
  checked: boolean
}

export interface Note {
  id: number
  title: string
  items: NoteCheckListItem[]
}
