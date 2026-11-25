import assert from 'node:assert/strict'
import { test } from 'node:test'
import { EditorHistory } from '../app/utils/editor-history.ts'
import { applyEdit } from '../app/utils/editor-session.ts'

const title = (...delta) => ({ type: 'title', delta })
const text = (key, ...delta) => ({ type: 'text', key, delta })
const item = key => ({ key, text: '', checked: false })

test('typing commits after 700 ms of inactivity, on blur, and before undo', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const history = new EditorHistory()
  const draft = { title: '', items: [] }
  history.apply(draft, title('a'))
  t.mock.timers.tick(699)
  history.apply(draft, title(1, 'b'))
  t.mock.timers.tick(699)
  history.apply(draft, title(2, 'c'))
  t.mock.timers.tick(700)
  history.apply(draft, title(3, 'd'))
  history.finishText()
  history.apply(draft, title(4, 'e'))
  for (const expected of ['abcd', 'abc', '']) {
    history.travel(draft, 'undo')
    assert.equal(draft.title, expected)
  }
  assert.equal(history.canUndo, false)
  for (const expected of ['abc', 'abcd', 'abcde']) {
    history.travel(draft, 'redo')
    assert.equal(draft.title, expected)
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
  assert.deepEqual(draft.items.map(i => i.key), ['a', 'c'])
  history.travel(draft, 'undo')
  assert.deepEqual(draft.items.map(i => i.key), ['a', 'b', 'c'])
  assert.deepEqual(draft.items[1], { key: 'b', checked: true, text: 'milk' })
  history.travel(draft, 'undo')
  assert.equal(draft.items[1].checked, false)
  history.travel(draft, 'undo')
  assert.equal(draft.items[1].text, '')
  history.travel(draft, 'undo')
  assert.equal(draft.title, 'old')
  while (history.canRedo) history.travel(draft, 'redo')
  assert.deepEqual(draft.items.map(i => i.key), ['a', 'c', 'd'])
})

test('first effective edit clears redo immediately, no-op edits preserve it', () => {
  const history = new EditorHistory()
  const draft = { title: '', items: [item('a')] }
  history.apply(draft, title('a'))
  history.travel(draft, 'undo')
  assert.equal(history.apply(draft, title()), false)
  assert.equal(history.apply(draft, { type: 'checked', key: 'a', value: false }), false)
  assert.equal(history.canRedo, true)
  history.apply(draft, title('b'))
  assert.equal(history.canRedo, false)
  history.apply(draft, title(-1))
  history.finishText()
  assert.equal(history.canUndo, false)
})

test('50 steps, compact text changes and reset with a pending timer', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const history = new EditorHistory()
  const prefix = 'x'.repeat(10000)
  const draft = { title: prefix, items: [] }
  for (let i = 0; i < 51; i++) {
    history.apply(draft, title(draft.title.length, '!'))
    history.finishText()
  }
  for (let i = 0; i < 50; i++) {
    assert.deepEqual(history.travel(draft, 'undo'), title(prefix.length + 50 - i, -1))
  }
  assert.equal(draft.title, prefix + '!')
  assert.equal(history.travel(draft, 'undo'), undefined)
  history.apply(draft, title(draft.title.length, '?'))
  history.reset()
  t.mock.timers.tick(700)
  assert.equal(history.canUndo, false)
  assert.equal(history.canRedo, false)
})

test('shared session closes the group on handoff, enforces ownership, and resets only after a successful save', async (t) => {
  const scope = new EventTarget()
  const previous = globalThis.self
  globalThis.self = scope
  t.after(() => {
    if (previous === undefined) delete globalThis.self
    else globalThis.self = previous
  })
  await import('../app/workers/editor-session.ts')
  function connect() {
    const { port1, port2 } = new MessageChannel()
    t.after(() => {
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
  assert.equal(draft.title, 'A')
  b.send('edit', { edit: title(1, 'B') })
  applyEdit(draft, title(1, 'B'))
  b.send('undo')
  applyEdit(draft, (await b.next('edit')).edit)
  assert.equal(draft.title, 'A')
  a.send('undo') // Former owner cannot change the history.
  b.send('undo')
  applyEdit(draft, (await b.next('edit')).edit)
  assert.equal(draft.title, '')
  b.send('redo')
  applyEdit(draft, (await b.next('edit')).edit)
  assert.equal(draft.title, 'A')

  const api = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 500 }))
  b.send('save')
  await b.next('failed')
  b.send('redo')
  applyEdit(draft, (await b.next('edit')).edit)
  assert.equal(draft.title, 'AB')
  api.mock.mockImplementation(async () => Response.json({ id: 5, title: 'AB', items: [] }))
  b.send('save')
  await b.next('saved')
  b.send('undo')
  b.send('release')
  assert.equal((await b.next('ready')).draft.title, 'AB')
})
