import type { Note, NoteDraft } from '~~/shared/types/note'
import type { TextEdit } from './text-edit'
import { applyText } from './text-edit.ts'

/** Черновик сессии. Ключ пункта сохраняется при удалении и восстановлении через undo. */
export interface EditorDraft extends NoteDraft {
  items: (NoteDraft['items'][number] & { key: string })[]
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
  = | { type: 'join', key: string, id?: number }
    | { type: 'activate' | 'release' | 'save' | 'delete' | 'finishText' | 'undo' | 'redo' | 'resetHistory', requestId: number }
    | { type: 'edit', edit: EditorEdit, requestId: number }
    | { type: 'leave' }

/**
 * Сообщение воркера вкладке. `ready` передаёт снимок черновика, `grant` также выдаёт
 * право ввода по ID запроса. Ревизия указывает, какой версии черновика соответствует сообщение.
 * В событиях `saved` и `deleted` флаг `own` отмечает вкладку, которая начала запрос.
 */
export type SessionEvent
  = | { type: 'ready', draft: EditorDraft, revision: number }
    | { type: 'grant', draft: EditorDraft, revision: number, requestId: number }
    | { type: 'edit', edit: EditorEdit, revision: number }
    | { type: 'history', canUndo: boolean, canRedo: boolean, completed: boolean }
    | { type: 'busy', value: boolean }
    | { type: 'saved' | 'deleted', note: Note, own: boolean }
    | { type: 'failed', action: 'save' | 'delete' }
    | { type: 'error' }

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
