import type { EditorDraft, EditorEdit } from './editor-session'
import { applyEdit } from './editor-session.ts'
import { applyText, diffText } from './text-edit.ts'

interface Step {
  forward: EditorEdit
  backward: EditorEdit
}

export class EditorHistory {
  private steps: Step[] = []
  private cursor = 0
  private group?: { key?: string, before: string, after: string }
  private timer?: ReturnType<typeof setTimeout>

  /** Учитывает и записанные шаги, и текущий ввод до его фиксации. */
  get canUndo(): boolean {
    return this.cursor > 0 || this.group?.before !== this.group?.after
  }

  /** Показывает, остались ли после курсора отменённые шаги для повтора. */
  get canRedo(): boolean {
    return this.cursor < this.steps.length
  }

  /** Записывает шаг на месте курсора, отбрасывает ветку redo и оставляет последние 50 шагов. */
  private append(step: Step): void {
    this.steps.splice(this.cursor, this.steps.length - this.cursor, step)
    if (this.steps.length > 50) this.steps.shift()
    this.cursor = this.steps.length
  }

  /** Завершает группу ввода. Если значение поля изменилось, сохраняет одну обратимую правку. */
  finishText(): void {
    clearTimeout(this.timer)
    this.timer = undefined
    const group = this.group
    this.group = undefined
    if (!group || group.before === group.after) return
    const field = group.key === undefined ? { type: 'title' } as const : { type: 'text', key: group.key } as const
    this.append({
      forward: { ...field, delta: diffText(group.before, group.after) },
      backward: { ...field, delta: diffText(group.after, group.before) },
    })
  }

  /**
   * Изменяет черновик на месте. Ввод в одном поле группируется до паузы в 700 мс
   * или вызова `finishText()`. Смена отметки, добавление и удаление пункта дают по одному шагу.
   * @returns `true`, если содержимое черновика изменилось.
   */
  apply(draft: EditorDraft, edit: EditorEdit): boolean {
    if (edit.type === 'title' || edit.type === 'text') {
      const key = edit.type === 'text' ? edit.key : undefined
      if (this.group && this.group.key !== key) this.finishText()
      const item = key === undefined ? undefined : draft.items.find(item => item.key === key)
      const before = key === undefined ? draft.title : item?.text
      if (before === undefined) return false
      const after = applyText(before, edit.delta)
      if (before === after) return false
      this.steps.length = this.cursor
      this.group ??= { key, before, after }
      this.group.after = after
      if (item) item.text = after
      else draft.title = after
      clearTimeout(this.timer)
      this.timer = setTimeout(() => this.finishText(), 700)
      return true
    }

    this.finishText()
    if (edit.type === 'add') {
      this.append({ forward: { ...edit, item: { ...edit.item } }, backward: { type: 'remove', key: edit.item.key } })
    }
    else {
      const index = draft.items.findIndex(item => item.key === edit.key)
      const item = draft.items[index]
      if (!item) return false
      if (edit.type === 'checked') {
        if (edit.value === item.checked) return false
        this.append({ forward: edit, backward: { ...edit, value: item.checked } })
      }
      else {
        this.append({ forward: edit, backward: { type: 'add', item: { ...item }, index } })
      }
    }
    applyEdit(draft, edit)
    return true
  }

  /**
   * Завершает текущий ввод и применяет к черновику один шаг отмены или повтора.
   * @returns Применённая правка для синхронизации вкладок или `undefined` на границе истории.
   */
  travel(draft: EditorDraft, direction: 'undo' | 'redo'): EditorEdit | undefined {
    this.finishText()
    const undo = direction === 'undo'
    const step = this.steps[undo ? this.cursor - 1 : this.cursor]
    if (!step) return
    const edit = undo ? step.backward : step.forward
    applyEdit(draft, edit)
    this.cursor += undo ? -1 : 1
    return edit
  }

  /** Очищает историю и отменяет таймер текущей группы ввода, сохраняя содержимое черновика. */
  reset(): void {
    clearTimeout(this.timer)
    this.timer = undefined
    this.group = undefined
    this.steps.length = 0
    this.cursor = 0
  }
}
