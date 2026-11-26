import type { EditorEdit, SessionEvent, SessionRequest, StoredDraft } from './editor-session'
import type { Note } from '~~/shared/types/note'

function openEditorWorker() {
  return new SharedWorker(new URL('../workers/editor-session.ts', import.meta.url), { type: 'module' })
}

/** Удаляет заметку через тот же воркер, который управляет открытыми редакторами. */
export async function deleteNoteFromList(id: number): Promise<Note> {
  const worker = openEditorWorker()
  const { port } = worker
  try {
    return await new Promise<Note>((resolve, reject) => {
      worker.onerror = reject
      port.onmessageerror = reject
      port.onmessage = ({ data }: MessageEvent<SessionEvent>) => {
        if (data.type === 'listDeleted') resolve(data.note)
        else if (data.type === 'failed') reject(new Error('Note deletion failed'))
      }
      port.postMessage({ type: 'deleteFromList', id } satisfies SessionRequest)
    })
  }
  finally {
    worker.onerror = null
    port.close()
  }
}

export function connectEditor(key: string, id: number | undefined, receive: (event: SessionEvent) => void, setWritable: (value: boolean) => void, stored?: StoredDraft) {
  const worker = openEditorWorker()
  const { port } = worker
  let ready = false
  let busy = false
  let sequence = 0
  let requested: number | undefined
  let granted: number | undefined

  function send(request: SessionRequest) {
    port.postMessage(request)
  }

  function inForeground() {
    return document.visibilityState === 'visible' && document.hasFocus()
  }

  function canWrite() {
    return granted !== undefined && granted === requested && !busy && inForeground()
  }

  function release() {
    setWritable(false)
    if (requested !== undefined) send({ type: 'release', requestId: requested })
    requested = undefined
    granted = undefined
  }

  function updateFocus() {
    if (!inForeground()) release()
    else if (ready && requested === undefined) {
      requested = ++sequence
      send({ type: 'activate', requestId: requested })
    }
  }

  port.onmessage = ({ data }: MessageEvent<SessionEvent>) => {
    if (data.type === 'grant') {
      if (requested !== data.requestId || !inForeground()) {
        send({ type: 'release', requestId: data.requestId })
        if (requested === data.requestId) requested = undefined
        return
      }
      receive({ ...data, type: 'ready' })
      granted = data.requestId
      setWritable(canWrite())
    }
    else if (data.type === 'ready') {
      receive(data)
      ready = true
      updateFocus()
    }
    else if (data.type === 'busy') {
      busy = data.value
      setWritable(canWrite())
      receive(data)
    }
    else receive(data)
  }
  worker.onerror = () => receive({ type: 'error' })
  window.addEventListener('focus', updateFocus)
  window.addEventListener('blur', release)
  document.addEventListener('visibilitychange', updateFocus)
  send({ type: 'join', key, id, stored })

  return {
    recover(restore: boolean) {
      if (granted === undefined || !canWrite()) return false
      send({ type: restore ? 'restore' : 'discardStored', requestId: granted })
      return true
    },
    edit(edit: EditorEdit) {
      if (granted === undefined || !canWrite()) return false
      // Edits and the eventual release travel in FIFO order on this port.
      send({ type: 'edit', edit, requestId: granted })
      return true
    },
    history(command: 'finishText' | 'undo' | 'redo') {
      if (granted === undefined || !canWrite()) return false
      send({ type: command, requestId: granted })
      return true
    },
    persist(action: 'save' | 'delete' | 'cancelEditing') {
      if (granted === undefined || !canWrite()) return
      busy = true
      setWritable(false)
      send({ type: action, requestId: granted })
    },
    close() {
      window.removeEventListener('focus', updateFocus)
      window.removeEventListener('blur', release)
      document.removeEventListener('visibilitychange', updateFocus)
      worker.onerror = null
      port.onmessage = null
      release()
      send({ type: 'leave' })
      port.close()
    },
  }
}
