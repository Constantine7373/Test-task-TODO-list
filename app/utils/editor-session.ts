import type { Note, NoteDraft } from '~~/shared/types/note'
import type { TextEdit } from './text-edit'
import { applyText } from './text-edit'

export interface EditorDraft extends NoteDraft {
  items: (NoteDraft['items'][number] & { key: string })[]
}

export type EditorEdit
  = | { type: 'title', delta: TextEdit }
    | { type: 'text', key: string, delta: TextEdit }
    | { type: 'checked', key: string, value: boolean }
    | { type: 'add', item: EditorDraft['items'][number] }
    | { type: 'remove', key: string }

export type SessionRequest
  = | { type: 'join', key: string, id?: number }
    | { type: 'activate' | 'release' | 'save' | 'delete', requestId: number }
    | { type: 'edit', edit: EditorEdit, requestId: number }
    | { type: 'leave' }

export type SessionEvent
  = | { type: 'ready', draft: EditorDraft, revision: number }
    | { type: 'grant', draft: EditorDraft, revision: number, requestId: number }
    | { type: 'edit', edit: EditorEdit, revision: number }
    | { type: 'busy', value: boolean }
    | { type: 'saved' | 'deleted', note: Note, own: boolean }
    | { type: 'failed', action: 'save' | 'delete' }
    | { type: 'error' }

export function applyEdit(draft: EditorDraft, edit: EditorEdit) {
  if (edit.type === 'title') draft.title = applyText(draft.title, edit.delta)
  else if (edit.type === 'add') draft.items.push({ ...edit.item })
  else {
    const index = draft.items.findIndex(item => item.key === edit.key)
    const item = draft.items[index]
    if (!item) return
    if (edit.type === 'remove') draft.items.splice(index, 1)
    else if (edit.type === 'checked') item.checked = edit.value
    else item.text = applyText(item.text, edit.delta)
  }
}
