import type { EditorEdit, SessionEvent, SessionRequest, StoredDraft } from './editor-session'
import type { Note } from '~~/shared/types/note'

const workerStartupTimeout = 8000

function openEditorWorker() {
  return new SharedWorker(new URL('../workers/editor-session.ts', import.meta.url), { type: 'module' })
}

/** Удаляет заметку через тот же воркер, который управляет открытыми редакторами. */
export async function deleteNoteFromList(id: number): Promise<Note | undefined> {
  let worker: SharedWorker
  try {
    worker = openEditorWorker()
  }
  catch {
    return undefined
  }
  const { port } = worker
  let timeout: ReturnType<typeof setTimeout> | undefined
  try {
    return await new Promise<Note | undefined>((resolve, reject) => {
      let dispatched = false
      function fail() {
        if (dispatched) reject(new Error('Note deletion result unavailable'))
        else resolve(undefined)
      }
      timeout = setTimeout(fail, workerStartupTimeout)
      worker.onerror = fail
      port.onmessageerror = fail
      port.onmessage = ({ data }: MessageEvent<SessionEvent>) => {
        if (data.type === 'pong' && !dispatched) {
          clearTimeout(timeout)
          try {
            port.postMessage({ type: 'deleteFromList', id } satisfies SessionRequest)
            dispatched = true
            timeout = setTimeout(fail, 30000)
          }
          catch { fail() }
        }
        else if (data.type === 'listDeleted') resolve(data.note)
        else if (data.type === 'failed') reject(new Error('Note deletion failed'))
      }
      try {
        port.postMessage({ type: 'ping' } satisfies SessionRequest)
      }
      catch { fail() }
    })
  }
  finally {
    clearTimeout(timeout)
    worker.onerror = null
    port.close()
  }
}

export function connectEditor(
  key: string,
  id: number | undefined,
  receive: (event: SessionEvent) => void,
  setWritable: (value: boolean) => void,
  onUnavailable: () => void,
  stored?: StoredDraft,
) {
  const worker = openEditorWorker()
  const { port } = worker
  let ready = false
  let busy = false
  let sequence = 0
  let requested: number | undefined
  let granted: number | undefined
  const startupTimer = setTimeout(onUnavailable, workerStartupTimeout)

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
      clearTimeout(startupTimer)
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
  worker.onerror = onUnavailable
  port.onmessageerror = onUnavailable
  try {
    send({ type: 'join', key, id, stored })
  }
  catch (error) {
    clearTimeout(startupTimer)
    worker.onerror = null
    port.close()
    throw error
  }
  window.addEventListener('focus', updateFocus)
  window.addEventListener('blur', release)
  document.addEventListener('visibilitychange', updateFocus)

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
      clearTimeout(startupTimer)
      window.removeEventListener('focus', updateFocus)
      window.removeEventListener('blur', release)
      document.removeEventListener('visibilitychange', updateFocus)
      worker.onerror = null
      port.onmessage = null
      port.onmessageerror = null
      try {
        release()
        send({ type: 'leave' })
      }
      catch {
        // Транспорт мог оборваться до закрытия вкладкой.
      }
      finally {
        port.close()
      }
    },
  }
}
