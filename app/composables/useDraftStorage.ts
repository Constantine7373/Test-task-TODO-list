import { noteSchemaVersion } from '~~/shared/types/note'
import type { NoteDraft } from '~~/shared/types/note'
import { sameNote } from '~/utils/editor-session'
import type { EditorDraft, StoredDraft } from '~/utils/editor-session'

/** Проверяет формат записи localStorage перед восстановлением черновика. */
function isStoredDraft(value: unknown): value is StoredDraft {
  if (!value || typeof value !== 'object') return false
  const record = value as Partial<StoredDraft>
  const draft = record.draft
  if (record.schemaVersion !== noteSchemaVersion || typeof record.sessionId !== 'string' || !Number.isSafeInteger(record.revision)
    || (record.revision ?? -1) < 0 || typeof draft?.title !== 'string' || !Array.isArray(draft.items)) return false
  const keys = new Set<string>()
  // Правки списка адресуются по ключу, поэтому каждый ключ должен однозначно определять пункт.
  return draft.items.every((item) => {
    if (!item || typeof item.key !== 'string' || !item.key || keys.has(item.key)
      || typeof item.text !== 'string' || typeof item.checked !== 'boolean') return false
    keys.add(item.key)
    return true
  })
}

/** Планирует локальную запись черновика и проверяет принадлежность ревизии при записи и удалении. */
export function useDraftStorage(onError: () => void, onWritten?: (revision: number) => void) {
  const prefix = 'notes:editor:'
  let pending: { key: string, sessionId: string, revision: number, draft: EditorDraft, base: NoteDraft } | undefined
  let pause: ReturnType<typeof setTimeout> | undefined
  let deadline: ReturnType<typeof setTimeout> | undefined
  let warned = false

  /** Сообщает о первом сбое хранилища за время жизни composable. */
  function reportError() {
    if (!warned) onError()
    warned = true
  }

  /** Возвращает проверенную запись или undefined для отсутствующего ключа. Ошибки чтения передаёт вызывающему коду. */
  function readRecord(key: string): StoredDraft | undefined {
    const json = localStorage.getItem(prefix + key)
    if (json === null) return
    return parseRecord(json)
  }

  function parseRecord(json: string): StoredDraft {
    const value: unknown = JSON.parse(json)
    if (isStoredDraft(value)) return value
    throw new Error('Unsupported local draft')
  }

  /** Читает кандидата на восстановление. При ошибке редактор может продолжить загрузку заметки. */
  function read(key: string) {
    try {
      return readRecord(key)
    }
    catch { reportError() }
  }

  /** Снимает оба таймера и освобождает ожидающую запись. */
  function cancel() {
    clearTimeout(pause)
    clearTimeout(deadline)
    deadline = undefined
    pending = undefined
  }

  /** Удаляет черновик указанной сессии до заданной ревизии включительно. */
  function remove(key: string, sessionId: string, revision: number) {
    // Сначала снимаем подходящую отложенную запись, иначе таймер вернёт удалённый черновик.
    if (pending?.key === key && pending.sessionId === sessionId && pending.revision <= revision) cancel()
    try {
      const stored = readRecord(key)
      if (stored?.sessionId === sessionId && stored.revision <= revision) localStorage.removeItem(prefix + key)
    }
    catch { reportError() }
  }

  /** После удаления заметки очищает все её локальные данные независимо от формата записи. */
  function removeDeleted(id: number) {
    const key = `note:${id}`
    if (pending?.key === key) cancel()
    try {
      localStorage.removeItem(prefix + key)
      const backupPrefix = `${prefix}backup:${key}:`
      for (const storedKey of Object.keys(localStorage)) {
        if (storedKey.startsWith(backupPrefix)) localStorage.removeItem(storedKey)
      }
    }
    catch { reportError() }
  }

  /** Немедленно обрабатывает последнюю запланированную запись. */
  function flush() {
    const write = pending
    cancel()
    if (!write) return
    const { key, sessionId, revision, draft, base } = write
    try {
      // После возврата к сохранённому содержимому предлагать восстановление больше не требуется.
      if (sameNote(draft, base)) return remove(key, sessionId, revision)
      const json = localStorage.getItem(prefix + key)
      let stored: StoredDraft | undefined
      if (json !== null) {
        try {
          stored = parseRecord(json)
        }
        catch {
          // Оставляем исходную запись, пока не записана её резервная копия.
          const backupKey = `${prefix}backup:${key}:${Date.now()}`
          localStorage.setItem(backupKey, json)
        }
      }
      // За время ожидания таймера другая вкладка могла записать более свежий черновик.
      if (stored && (stored.sessionId !== sessionId || stored.revision > revision)) return
      const record: StoredDraft = { schemaVersion: noteSchemaVersion, sessionId, revision, draft }
      localStorage.setItem(prefix + key, JSON.stringify(record))
      warned = false
      onWritten?.(revision)
    }
    catch { reportError() }
  }

  /** Откладывает запись до паузы в 700 мс. При непрерывном вводе первый таймер на 5 с ограничивает ожидание. */
  function schedule(key: string, sessionId: string, revision: number, draft: EditorDraft, base: NoteDraft) {
    pending = { key, sessionId, revision, draft, base }
    clearTimeout(pause)
    pause = setTimeout(flush, 700)
    deadline ??= setTimeout(flush, 5000)
  }

  return { read, remove, removeDeleted, schedule, flush }
}
