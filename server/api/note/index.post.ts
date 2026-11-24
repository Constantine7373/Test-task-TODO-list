import type { Note } from '#shared/types/note'
import { note } from '../../database/schemas/note'
import { getDb } from '../../database/utils/db'
import { readNoteDraft } from '../../utils/note-request'

export default defineEventHandler(async (event): Promise<Note> => {
  const draft = await readNoteDraft(event)
  const [created] = await getDb(event).insert(note).values(draft).returning()

  if (!created) {
    throw createError({ statusCode: 500, statusMessage: 'Note was not created' })
  }

  setResponseStatus(event, 201)
  return created
})
