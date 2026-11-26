import type { Note, NoteDraft } from '~~/shared/types/note'
import type { EditorDraft, SessionEvent, SessionRequest, StoredDraft } from '../utils/editor-session'
import { sameNote } from '../utils/editor-session.ts'
import { EditorHistory } from '../utils/editor-history.ts'

/** Общий для вкладок черновик одной заметки, его история и состояние права ввода. */
interface Session {
  sessionId: string
  key: string
  id?: number
  revision: number
  history: EditorHistory
  ports: Set<MessagePort>
  /** Ожидающие запросы активации. У каждого порта может быть один актуальный запрос. */
  requests: Map<MessagePort, number>
  owner?: { port: MessagePort, requestId: number }
  busy: boolean
  /** Вкладки, открытые во время загрузки, ждут один и тот же черновик. */
  ready: Promise<EditorDraft>
  draft?: EditorDraft
  base?: NoteDraft
  stored?: StoredDraft
}

const sessions = new Map<string, Session>()
const deletions = new Map<string, Promise<Note>>()
const noteNotFound = new Error('Note not found')

async function loadDraft(id?: number): Promise<EditorDraft> {
  if (id === undefined) return { title: '', items: [] }
  const response = await fetch(`/api/note/${id}`)
  if (response.status === 404) throw noteNotFound
  if (!response.ok) throw new Error('Could not load note')
  const note: NoteDraft = await response.json()
  return { title: note.title, items: note.items.map(item => ({ ...item, key: crypto.randomUUID() })) }
}

function send(port: MessagePort, event: SessionEvent) {
  port.postMessage(event)
}

function broadcast(session: Session, event: SessionEvent) {
  for (const peer of session.ports) send(peer, event)
}

function publishHistory(session: Session, completedFor?: MessagePort) {
  const { canUndo, canRedo } = session.history
  for (const peer of session.ports)
    send(peer, { type: 'history', canUndo, canRedo, completed: peer === completedFor })
}

function grantNext(session: Session) {
  if (!session.draft || session.owner || session.busy) return
  const next = Array.from(session.requests).at(-1)
  if (!next) return
  const [port, requestId] = next
  session.requests.delete(port)
  session.owner = { port, requestId }
  send(port, { ...snapshot(session), type: 'grant', requestId })
}

function snapshot(session: Session) {
  return { type: 'ready', sessionId: session.sessionId, draft: session.draft!, base: session.base!, revision: session.revision, recoveryPending: !!session.stored } as const
}

function release(session: Session, port: MessagePort, requestId?: number) {
  if (requestId === undefined || session.requests.get(port) === requestId) session.requests.delete(port)
  const owner = session.owner
  if (owner?.port !== port || (requestId !== undefined && owner.requestId !== requestId)) return
  session.history.finishText()
  session.owner = undefined
  if (session.draft) broadcast(session, snapshot(session))
  grantNext(session)
}

function forgetEmpty(session: Session) {
  if (!session.ports.size && !session.busy && sessions.get(session.key) === session) sessions.delete(session.key)
}

function endSession(session: Session) {
  sessions.delete(session.key)
  session.history.reset()
  session.draft = undefined
  session.stored = undefined
  session.requests.clear()
  session.owner = undefined
}

/** Блокирует открытые редакторы на время удаления, в том числе при запросе из списка. */
async function deleteNote(id: number, port: MessagePort, fromList: boolean) {
  const key = `note:${id}`
  const session = sessions.get(key)
  if (session?.busy || deletions.has(key)) {
    send(port, { type: 'failed', action: 'delete' })
    return
  }
  if (session) {
    session.busy = true
    session.history.finishText()
    broadcast(session, { type: 'busy', value: true })
  }
  const request = fetch(`/api/note/${id}`, { method: 'DELETE' }).then(async (response): Promise<Note> => {
    if (!response.ok) throw new Error('Note deletion failed')
    return response.json()
  })
  deletions.set(key, request)
  try {
    const note = await request
    if (session) {
      endSession(session)
      for (const peer of session.ports)
        send(peer, { type: 'deleted', note, own: peer === port, revision: session.revision })
    }
    if (fromList) send(port, { type: 'listDeleted', note })
  }
  catch {
    send(port, { type: 'failed', action: 'delete' })
  }
  finally {
    deletions.delete(key)
    if (session && sessions.get(key) === session) {
      session.busy = false
      broadcast(session, { type: 'busy', value: false })
      grantNext(session)
      forgetEmpty(session)
    }
  }
}

async function saveNote(session: Session, port: MessagePort) {
  const draft = session.draft!
  const id = session.id
  session.busy = true
  session.history.finishText()
  broadcast(session, { type: 'busy', value: true })
  try {
    const url = id === undefined ? '/api/note' : `/api/note/${id}`
    const response = await fetch(url, {
      method: id === undefined ? 'POST' : 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: draft.title, items: draft.items.map(({ text, checked }) => ({ text, checked })) }),
    })
    if (!response.ok) throw new Error('Note request failed')
    const note: Note = await response.json()
    session.base = note
    session.history.reset()
    publishHistory(session)
    if (id === undefined) {
      sessions.delete(session.key)
      session.key = `note:${note.id}`
      session.id = note.id
      sessions.set(session.key, session)
    }
    for (const peer of session.ports) send(peer, { type: 'saved', note, own: peer === port, revision: session.revision })
  }
  catch {
    send(port, { type: 'failed', action: 'save' })
  }
  finally {
    session.busy = false
    broadcast(session, { type: 'busy', value: false })
    grantNext(session)
    forgetEmpty(session)
  }
}

self.addEventListener('connect', (event: Event) => {
  const port = (event as MessageEvent).ports[0]!
  let session: Session | undefined

  function leave() {
    if (!session) return
    session.ports.delete(port)
    release(session, port)
    forgetEmpty(session)
    session = undefined
    port.close()
  }

  port.addEventListener('close', leave)
  port.onmessage = async ({ data }: MessageEvent<SessionRequest>) => {
    if (data.type === 'ping') send(port, { type: 'pong' })
    else if (data.type === 'deleteFromList' && !session) {
      await deleteNote(data.id, port, true)
    }
    else if (data.type === 'join' && !session) {
      // Первый порт создаёт сессию, остальные подключаются к существующему черновику.
      session = sessions.get(data.key)
      if (!session) {
        session = {
          key: data.key,
          id: data.id,
          sessionId: data.stored?.sessionId ?? crypto.randomUUID(),
          revision: data.stored?.revision ?? 0,
          stored: data.stored,
          history: new EditorHistory(),
          ports: new Set(),
          requests: new Map(),
          busy: false,
          ready: (async () => {
            const deletion = deletions.get(data.key)
            if (deletion) await deletion.catch(() => undefined)
            return loadDraft(data.id)
          })(),
        }
        sessions.set(data.key, session)
      }
      session.ports.add(port)
      const joined = session
      try {
        const draft = await joined.ready
        // Вкладка могла уйти, пока загружалась заметка.
        if (session !== joined || sessions.get(joined.key) !== joined) return
        if (!joined.draft) {
          joined.base = draft
          joined.draft = structuredClone(draft)
          if (joined.stored && sameNote(joined.stored.draft, draft)) joined.stored = undefined
        }
        send(port, snapshot(joined))
        send(port, { type: 'history', canUndo: joined.history.canUndo, canRedo: joined.history.canRedo, completed: false })
        send(port, { type: 'busy', value: joined.busy })
      }
      catch (error) {
        // После ошибки загрузки освобождаем порт и удаляем сессию, если она пуста.
        send(port, { type: error === noteNotFound ? 'notFound' : 'error' })
        leave()
      }
    }
    // При выходе владелец передаёт право ввода следующей ожидающей вкладке.
    else if (data.type === 'leave') leave()
    else if (session?.draft && data.type !== 'join' && data.type !== 'deleteFromList') {
      if (data.type === 'activate') {
        // Запрос остаётся в очереди, пока занят редактор или выполняется запрос к API.
        session.requests.set(port, data.requestId)
        grantNext(session)
      }
      // ID позволяет отозвать запрос или вернуть выданное право даже при быстром переключении вкладок.
      else if (data.type === 'release') release(session, port, data.requestId)
      // Воркер принимает команды только от текущего владельца и только после завершения запроса к API.
      else if (!session.busy && session.owner?.port === port && session.owner.requestId === data.requestId) {
        if (data.type === 'cancelEditing') {
          endSession(session)
          broadcast(session, { type: 'cancelled', revision: session.revision })
        }
        else if (session.stored) {
          if (data.type !== 'restore' && data.type !== 'discardStored') return
          if (data.type === 'restore') session.draft = session.stored.draft
          session.stored = undefined
          session.revision++
          session.history.reset()
          broadcast(session, snapshot(session))
          publishHistory(session)
        }
        else if (data.type === 'edit') {
          // Ревизия растёт только при изменении черновика. Инициатор уже применил правку локально.
          if (!session.history.apply(session.draft, data.edit)) return
          session.revision++
          for (const peer of session.ports) {
            if (peer !== port) send(peer, { type: 'edit', edit: data.edit, revision: session.revision })
          }
          publishHistory(session)
        }
        // Потеря фокуса завершает группу ввода до истечения паузы в 700 мс.
        else if (data.type === 'finishText') session.history.finishText()
        else if (data.type === 'undo' || data.type === 'redo') {
          // Шаг применяет воркер, поэтому результат нужен всем вкладкам, включая инициатора.
          const edit = session.history.travel(session.draft, data.type)
          if (edit) broadcast(session, { type: 'edit', edit, revision: ++session.revision })
          publishHistory(session, port)
        }
        else if (data.type === 'save') await saveNote(session, port)
        else if (data.type === 'delete' && session.id !== undefined) await deleteNote(session.id, port, false)
      }
    }
  }
})
