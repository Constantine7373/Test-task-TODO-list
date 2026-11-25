import type { Note, NoteDraft } from '~~/shared/types/note'
import type { EditorDraft, SessionEvent, SessionRequest } from '../utils/editor-session'
import { applyEdit } from '../utils/editor-session'

interface Session {
  key: string
  id?: number
  revision: number
  ports: Set<MessagePort>
  requests: Map<MessagePort, number>
  owner?: { port: MessagePort, requestId: number }
  busy: boolean
  ready: Promise<EditorDraft>
  draft?: EditorDraft
}

const sessions = new Map<string, Session>()

async function loadDraft(id?: number): Promise<EditorDraft> {
  if (id === undefined) return { title: '', items: [] }
  const response = await fetch(`/api/note/${id}`)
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

function grantNext(session: Session) {
  if (!session.draft || session.owner || session.busy) return
  const next = Array.from(session.requests).at(-1)
  if (!next) return
  const [port, requestId] = next
  session.requests.delete(port)
  session.owner = { port, requestId }
  send(port, { type: 'grant', draft: session.draft, revision: session.revision, requestId })
}

function release(session: Session, port: MessagePort, requestId?: number) {
  if (requestId === undefined || session.requests.get(port) === requestId) session.requests.delete(port)
  const owner = session.owner
  if (owner?.port !== port || (requestId !== undefined && owner.requestId !== requestId)) return
  session.owner = undefined
  if (session.draft) broadcast(session, { type: 'ready', draft: session.draft, revision: session.revision })
  grantNext(session)
}

function forgetEmpty(session: Session) {
  if (!session.ports.size && !session.busy && sessions.get(session.key) === session) sessions.delete(session.key)
}

async function persist(session: Session, port: MessagePort, action: 'save' | 'delete') {
  const draft = session.draft!
  const id = session.id
  session.busy = true
  broadcast(session, { type: 'busy', value: true })
  try {
    const url = id === undefined ? '/api/note' : `/api/note/${id}`
    const options = action === 'delete'
      ? { method: 'DELETE' }
      : {
          method: id === undefined ? 'POST' : 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: draft.title, items: draft.items.map(({ text, checked }) => ({ text, checked })) }),
        }
    const response = await fetch(url, options)
    if (!response.ok) throw new Error('Note request failed')
    const note: Note = await response.json()
    if (action === 'delete') {
      sessions.delete(session.key)
      session.draft = undefined
      session.requests.clear()
      session.owner = undefined
    }
    else if (id === undefined) {
      sessions.delete(session.key)
      session.key = `note:${note.id}`
      session.id = note.id
      sessions.set(session.key, session)
    }
    for (const peer of session.ports) send(peer, { type: action === 'delete' ? 'deleted' : 'saved', note, own: peer === port })
  }
  catch {
    send(port, { type: 'failed', action })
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
    if (data.type === 'join' && !session) {
      session = sessions.get(data.key)
      if (!session) {
        session = { key: data.key, id: data.id, revision: 0, ports: new Set(), requests: new Map(), busy: false, ready: loadDraft(data.id) }
        sessions.set(data.key, session)
      }
      session.ports.add(port)
      const joined = session
      try {
        const draft = await joined.ready
        if (session !== joined) return
        joined.draft = draft
        send(port, { type: 'ready', draft, revision: joined.revision })
        send(port, { type: 'busy', value: joined.busy })
      }
      catch {
        send(port, { type: 'error' })
        leave()
      }
    }
    else if (data.type === 'leave') leave()
    else if (session?.draft && data.type !== 'join') {
      if (data.type === 'activate') {
        session.requests.set(port, data.requestId)
        grantNext(session)
      }
      else if (data.type === 'release') release(session, port, data.requestId)
      else if (!session.busy && session.owner?.port === port && session.owner.requestId === data.requestId) {
        if (data.type === 'edit') {
          applyEdit(session.draft, data.edit)
          session.revision++
          for (const peer of session.ports) {
            if (peer !== port) send(peer, { type: 'edit', edit: data.edit, revision: session.revision })
          }
        }
        else if (data.type === 'save' || (data.type === 'delete' && session.id !== undefined)) {
          await persist(session, port, data.type)
        }
      }
    }
  }
})
