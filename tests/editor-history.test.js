import { afterEach, expect, test, vi } from 'vitest'
import { EditorHistory } from '../app/utils/editor-history.ts'
import { applyEdit } from '../app/utils/editor-session.ts'

const title = (...delta) => ({ type: 'title', delta })
const text = (key, ...delta) => ({ type: 'text', key, delta })
const item = key => ({ key, text: '', checked: false })

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

test('typing commits after 700 ms of inactivity, on blur, and before undo', () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const history = new EditorHistory()
  const draft = { title: '', items: [] }
  history.apply(draft, title('a'))
  vi.advanceTimersByTime(699)
  history.apply(draft, title(1, 'b'))
  vi.advanceTimersByTime(699)
  history.apply(draft, title(2, 'c'))
  vi.advanceTimersByTime(700)
  history.apply(draft, title(3, 'd'))
  history.finishText()
  history.apply(draft, title(4, 'e'))
  for (const expected of ['abcd', 'abc', '']) {
    history.travel(draft, 'undo')
    expect(draft.title).toBe(expected)
  }
  expect(history.canUndo).toBe(false)
  for (const expected of ['abc', 'abcd', 'abcde']) {
    history.travel(draft, 'redo')
    expect(draft.title).toBe(expected)
  }
})

test('field switches and checklist actions are separate reversible steps', () => {
  const history = new EditorHistory()
  const draft = { title: 'old', items: [item('a'), item('b'), item('c')] }
  history.apply(draft, title('new', -3))
  history.apply(draft, text('b', 'milk'))
  history.apply(draft, { type: 'checked', key: 'b', value: true })
  history.apply(draft, { type: 'remove', key: 'b' })
  history.apply(draft, { type: 'add', item: item('d') })
  history.travel(draft, 'undo')
  expect(draft.items.map(i => i.key)).toStrictEqual(['a', 'c'])
  history.travel(draft, 'undo')
  expect(draft.items.map(i => i.key)).toStrictEqual(['a', 'b', 'c'])
  expect(draft.items[1]).toStrictEqual({ key: 'b', checked: true, text: 'milk' })
  history.travel(draft, 'undo')
  expect(draft.items[1].checked).toBe(false)
  history.travel(draft, 'undo')
  expect(draft.items[1].text).toBe('')
  history.travel(draft, 'undo')
  expect(draft.title).toBe('old')
  while (history.canRedo) history.travel(draft, 'redo')
  expect(draft.items.map(i => i.key)).toStrictEqual(['a', 'c', 'd'])
})

test('first effective edit clears redo immediately, no-op edits preserve it', () => {
  const history = new EditorHistory()
  const draft = { title: '', items: [item('a')] }
  history.apply(draft, title('a'))
  history.travel(draft, 'undo')
  expect(history.apply(draft, title())).toBe(false)
  expect(history.apply(draft, { type: 'checked', key: 'a', value: false })).toBe(false)
  expect(history.canRedo).toBe(true)
  history.apply(draft, title('b'))
  expect(history.canRedo).toBe(false)
  history.apply(draft, title(-1))
  history.finishText()
  expect(history.canUndo).toBe(false)
})

test('editing after undo keeps earlier steps and replaces the redo branch', () => {
  const history = new EditorHistory()
  const draft = { title: '', items: [item('a')] }
  history.apply(draft, title('List'))
  history.apply(draft, text('a', 'milk'))
  history.travel(draft, 'undo')
  expect(draft).toStrictEqual({ title: 'List', items: [item('a')] })
  expect(history.canUndo).toBe(true)
  expect(history.canRedo).toBe(true)

  history.apply(draft, text('a', 'tea'))
  expect(history.canRedo).toBe(false)
  expect(history.travel(draft, 'redo')).toBeUndefined()
  expect(history.travel(draft, 'undo')).toStrictEqual(text('a', -3))
  expect(history.travel(draft, 'undo')).toStrictEqual(title(-4))
  expect(draft).toStrictEqual({ title: '', items: [item('a')] })

  expect(history.travel(draft, 'redo')).toStrictEqual(title('List'))
  expect(history.travel(draft, 'redo')).toStrictEqual(text('a', 'tea'))
  expect(draft).toStrictEqual({ title: 'List', items: [{ ...item('a'), text: 'tea' }] })
  expect(history.canRedo).toBe(false)
})

test('undo and redo replace an entire emoji inside a checklist item', () => {
  const history = new EditorHistory()
  const draft = { title: 'List', items: [{ ...item('a'), text: 'Buy 🍎 today' }] }

  history.apply(draft, text('a', 4, '🍐', -2))
  expect(draft.items[0].text).toBe('Buy 🍐 today')
  expect(history.canUndo).toBe(true)
  expect(history.travel(draft, 'undo')).toStrictEqual(text('a', 4, '🍎', -2))
  expect(draft.items[0].text).toBe('Buy 🍎 today')
  expect(history.travel(draft, 'redo')).toStrictEqual(text('a', 4, '🍐', -2))
  expect(draft.items[0].text).toBe('Buy 🍐 today')
})

test('50 steps, compact text changes and reset with a pending timer', () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const history = new EditorHistory()
  const prefix = 'x'.repeat(10000)
  const draft = { title: prefix, items: [] }
  for (let i = 0; i < 51; i++) {
    history.apply(draft, title(draft.title.length, '!'))
    history.finishText()
  }
  for (let i = 0; i < 50; i++) {
    expect(history.travel(draft, 'undo')).toStrictEqual(title(prefix.length + 50 - i, -1))
  }
  expect(draft.title).toBe(prefix + '!')
  expect(history.travel(draft, 'undo')).toBeUndefined()
  history.apply(draft, title(draft.title.length, '?'))
  expect(vi.getTimerCount()).toBe(1)
  history.reset()
  expect(vi.getTimerCount()).toBe(0)
  vi.advanceTimersByTime(700)
  expect(draft.title).toBe(prefix + '!?')
  expect(history.canUndo).toBe(false)
  expect(history.canRedo).toBe(false)
})

test('shared session closes the group on handoff, enforces ownership, and resets only after a successful save', async ({ onTestFinished }) => {
  const scope = new EventTarget()
  vi.stubGlobal('self', scope)
  vi.resetModules()
  await import('../app/workers/editor-session.ts')
  function connect() {
    const { port1, port2 } = new MessageChannel()
    onTestFinished(() => {
      port1.close()
      port2.close()
    })
    scope.dispatchEvent(Object.assign(new Event('connect'), { ports: [port2] }))
    const next = type => new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        port1.removeEventListener('message', handler)
        reject(new Error('Missing worker event: ' + type))
      }, 2000)
      function handler({ data }) {
        if (data.type !== type) return
        clearTimeout(timeout)
        port1.removeEventListener('message', handler)
        resolve(data)
      }
      port1.addEventListener('message', handler)
    })
    port1.start()
    const send = (type, fields = {}) => port1.postMessage({ type, requestId: 1, ...fields })
    send('join', { key: 'draft:history' })
    return { send, next }
  }
  const a = connect()
  const b = connect()
  await Promise.all([a.next('ready'), b.next('ready')])
  a.send('activate')
  await a.next('grant')
  a.send('edit', { edit: title('A') })
  a.send('release')
  b.send('activate')
  const { draft } = await b.next('grant')
  expect(draft.title).toBe('A')
  b.send('edit', { edit: title(1, 'B') })
  applyEdit(draft, title(1, 'B'))
  await a.next('edit')
  b.send('undo')
  const [peerUndo, ownerUndo] = await Promise.all([a.next('edit'), b.next('edit')])
  expect(peerUndo).toStrictEqual(ownerUndo)
  applyEdit(draft, ownerUndo.edit)
  expect(draft.title).toBe('A')
  a.send('undo') // Former owner cannot change the history.
  a.send('ping')
  await a.next('pong')
  b.send('undo')
  applyEdit(draft, (await b.next('edit')).edit)
  expect(draft.title).toBe('')
  b.send('redo')
  applyEdit(draft, (await b.next('edit')).edit)
  expect(draft.title).toBe('A')

  const api = vi.fn()
    .mockResolvedValueOnce(new Response(null, { status: 500 }))
    .mockResolvedValueOnce(Response.json({ id: 5, title: 'AB', items: [] }))
  vi.stubGlobal('fetch', api)
  b.send('save')
  await b.next('failed')
  b.send('redo')
  applyEdit(draft, (await b.next('edit')).edit)
  expect(draft.title).toBe('AB')
  b.send('save')
  const { revision } = await b.next('saved')
  b.send('undo')
  expect(await b.next('history')).toStrictEqual({ type: 'history', canUndo: false, canRedo: false, completed: true })
  b.send('release')
  expect(await b.next('ready')).toMatchObject({ draft: { title: 'AB' }, revision })
})
