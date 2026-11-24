import type { NoteDraft } from '~~/shared/types/note'
import type { EditorDraft, SessionEvent, SessionRequest } from '../utils/editor-session'
import { applyEdit } from '../utils/editor-session'

interface Session {
  key: string
  ports: Set<MessagePort>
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

self.addEventListener('connect', (event: Event) => {
  const port = (event as MessageEvent).ports[0]!
  let session: Session | undefined

  function leave() {
    if (!session) return
    session.ports.delete(port)
    if (!session.ports.size && sessions.get(session.key) === session) sessions.delete(session.key)
    session = undefined
    port.close()
  }

  port.addEventListener('close', leave)
  port.onmessage = async ({ data }: MessageEvent<SessionRequest>) => {
    if (data.type === 'join' && !session) {
      session = sessions.get(data.key)
      if (!session) {
        session = { key: data.key, ports: new Set(), ready: loadDraft(data.id) }
        sessions.set(data.key, session)
      }
      session.ports.add(port)
      const joined = session
      try {
        const draft = await joined.ready
        if (session !== joined) return
        joined.draft = draft
        send(port, { type: 'ready', draft })
      }
      catch {
        send(port, { type: 'error' })
        leave()
      }
    }
    else if (data.type === 'leave') leave()
    else if (session?.draft) {
      if (data.type === 'edit') {
        applyEdit(session.draft, data.edit)
        for (const peer of session.ports) send(peer, { ...data, own: peer === port })
      }
      else if (data.type === 'created') {
        sessions.delete(session.key)
        session.key = `note:${data.id}`
        sessions.set(session.key, session)
        for (const peer of session.ports) send(peer, data)
      }
      else if (data.type === 'deleted') {
        sessions.delete(session.key)
        for (const peer of session.ports) send(peer, data)
      }
    }
  }
})
