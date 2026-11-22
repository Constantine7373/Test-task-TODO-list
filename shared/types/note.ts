interface NoteItem {
  text: string
  checked: boolean
}

export interface NoteProps {
  id?: number
  title: string
  items: NoteItem[] 
}