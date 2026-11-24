import type { EditorDraft, EditorEdit, SessionEvent, SessionRequest } from './editor-session'
import { applyEdit } from './editor-session'

export function connectEditor(key: string, id: number | undefined, receive: (event: SessionEvent) => void) {
  const worker = new SharedWorker(new URL('../workers/editor-session.ts', import.meta.url), { type: 'module' })
  const { port } = worker
  const pending: EditorEdit[] = []
  let confirmed: EditorDraft

  function send(request: SessionRequest) {
    port.postMessage(request)
  }

  // Reapply local input that was sent after the worker's latest acknowledgement.
  function displayDraft() {
    const draft = structuredClone(confirmed)
    for (const edit of pending) applyEdit(draft, edit)
    receive({ type: 'ready', draft })
  }

  port.onmessage = ({ data }: MessageEvent<SessionEvent>) => {
    if (data.type === 'ready') {
      confirmed = data.draft
      displayDraft()
    }
    else if (data.type === 'edit') {
      applyEdit(confirmed, data.edit)
      if (data.own) pending.shift()
      displayDraft()
    }
    else receive(data)
  }
  worker.onerror = () => receive({ type: 'error' })
  send({ type: 'join', key, id })

  return {
    send,
    edit(edit: EditorEdit) {
      pending.push(edit)
      send({ type: 'edit', edit })
      displayDraft()
    },
    close() {
      worker.onerror = null
      port.onmessage = null
      send({ type: 'leave' })
      port.close()
    },
  }
}
