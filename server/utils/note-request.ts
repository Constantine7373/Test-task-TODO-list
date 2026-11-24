import type { H3Event } from 'h3'
import type { NoteDraft } from '#shared/types/note'

const maxPostgresInteger = 2_147_483_647

export function getNoteId(event: H3Event): number {
  const param = getRouterParam(event, 'id', { decode: true })
  const id = Number(param)

  if (!param || !/^\d+$/.test(param) || id < 1 || id > maxPostgresInteger) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid note ID' })
  }

  return id
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isNoteItem(value: unknown): value is NoteDraft['items'][number] {
  return isRecord(value) && typeof value.text === 'string' && typeof value.checked === 'boolean'
}

export async function readNoteDraft(event: H3Event): Promise<NoteDraft> {
  const body = await readBody<unknown>(event, { strict: true })

  if (!isRecord(body) || typeof body.title !== 'string' || !Array.isArray(body.items) || !body.items.every(isNoteItem)) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid note body' })
  }

  const { title, items } = body

  if (title.trim() === '' && items.length === 0) {
    throw createError({ statusCode: 400, statusMessage: 'A note requires a title or checklist items' })
  }

  return { title, items: items.map(({ text, checked }) => ({ text, checked })) }
}
