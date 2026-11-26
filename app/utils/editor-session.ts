import type { Note, NoteDraft } from '~~/shared/types/note'
import type { TextEdit } from './text-edit'
import { applyText } from './text-edit.ts'

/** Черновик сессии. Ключ пункта сохраняется при удалении и восстановлении через undo. */
export interface EditorDraft extends NoteDraft {
  items: (NoteDraft['items'][number] & { key: string })[]
}

export interface StoredDraft {
  sessionId: string
  schemaVersion: number
  revision: number
  draft: EditorDraft
}

/** Служебные ключи пунктов меняются между сессиями, а содержимое заметки сохраняется. */
export function sameNote(a: NoteDraft, b: NoteDraft) {
  return a.title === b.title && a.items.length === b.items.length
    && a.items.every((item, i) => item.text === b.items[i]?.text && item.checked === b.items[i]?.checked)
}

interface SessionSnapshot {
  sessionId: string
  draft: EditorDraft
  base: NoteDraft
  revision: number
  recoveryPending: boolean
}

/**
 * Правка черновика. Для текста передаётся дельта, для существующего пункта — его ключ.
 * При добавлении `index` задаёт позицию вставки. По умолчанию пункт добавляется в конец.
 */
export type EditorEdit
  = | { type: 'title', delta: TextEdit }
    | { type: 'text', key: string, delta: TextEdit }
    | { type: 'checked', key: string, value: boolean }
    | { type: 'add', item: EditorDraft['items'][number], index?: number }
    | { type: 'remove', key: string }

/**
 * Сообщение вкладки воркеру. `join` выбирает сессию по ключу, `leave` отключает порт.
 * Вкладка указывает ID своего запроса активации при отзыве запроса и отправке команд редактора.
 */
export type SessionRequest
  = | { type: 'join', key: string, id?: number, stored?: StoredDraft }
    | { type: 'ping' }
    | { type: 'restore' | 'discardStored', requestId: number }
    | { type: 'activate' | 'release' | 'save' | 'delete' | 'finishText' | 'undo' | 'redo' | 'cancelEditing', requestId: number }
    | { type: 'deleteFromList', id: number }
    | { type: 'edit', edit: EditorEdit, requestId: number }
    | { type: 'leave' }

/**
 * Сообщение воркера вкладке. `ready` передаёт снимок черновика, `grant` также выдаёт
 * право ввода по ID запроса. Ревизия указывает, какой версии черновика соответствует сообщение.
 * В событиях `saved` и `deleted` флаг `own` отмечает вкладку, которая начала запрос.
 */
export type SessionEvent
  = | ({ type: 'ready' } & SessionSnapshot)
    | { type: 'pong' }
    | ({ type: 'grant', requestId: number } & SessionSnapshot)
    | { type: 'edit', edit: EditorEdit, revision: number }
    | { type: 'history', canUndo: boolean, canRedo: boolean, completed: boolean }
    | { type: 'busy', value: boolean }
    | { type: 'saved' | 'deleted', note: Note, own: boolean, revision: number }
    | { type: 'cancelled', revision: number }
    | { type: 'listDeleted', note: Note }
    | { type: 'failed', action: 'save' | 'delete' }
    | { type: 'error' }
    | { type: 'notFound' }

export function applyEdit(draft: EditorDraft, edit: EditorEdit) {
  if (edit.type === 'title') draft.title = applyText(draft.title, edit.delta)
  else if (edit.type === 'add') draft.items.splice(edit.index ?? draft.items.length, 0, { ...edit.item })
  else {
    const index = draft.items.findIndex(item => item.key === edit.key)
    const item = draft.items[index]
    if (!item) return
    if (edit.type === 'remove') draft.items.splice(index, 1)
    else if (edit.type === 'checked') item.checked = edit.value
    else item.text = applyText(item.text, edit.delta)
  }
}
