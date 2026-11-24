import type { NoteDraft } from '~~/shared/types/note'

export interface EditorDraft extends NoteDraft {
  items: (NoteDraft['items'][number] & { key: string })[]
}

export type EditorEdit
  = | { type: 'title', value: string }
    | { type: 'text', key: string, value: string }
    | { type: 'checked', key: string, value: boolean }
    | { type: 'add', item: EditorDraft['items'][number] }
    | { type: 'remove', key: string }

export type SessionRequest
  = | { type: 'join', key: string, id?: number }
    | { type: 'edit', edit: EditorEdit }
    | { type: 'created', id: number }
    | { type: 'deleted' }
    | { type: 'leave' }

export type SessionEvent
  = | { type: 'ready', draft: EditorDraft }
    | { type: 'edit', edit: EditorEdit, own: boolean }
    | { type: 'created', id: number }
    | { type: 'deleted' | 'error' }

export function applyEdit(draft: EditorDraft, edit: EditorEdit) {
  if (edit.type === 'title') draft.title = edit.value
  else if (edit.type === 'add') draft.items.push({ ...edit.item })
  else {
    const index = draft.items.findIndex(item => item.key === edit.key)
    const item = draft.items[index]
    if (!item) return
    if (edit.type === 'remove') draft.items.splice(index, 1)
    else if (edit.type === 'checked') item.checked = edit.value
    else item.text = edit.value
  }
}
