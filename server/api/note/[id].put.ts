import { eq } from 'drizzle-orm'
import type { Note } from '#shared/types/note'
import { note } from '../../database/schemas/note'
import { getDb } from '../../database/utils/db'
import { getNoteId, readNoteDraft } from '../../utils/note-request'

export default defineEventHandler(async (event): Promise<Note> => {
  const id = getNoteId(event)
  const draft = await readNoteDraft(event)
  const [updated] = await getDb(event).update(note).set(draft).where(eq(note.id, id)).returning()

  if (!updated) {
    throw createError({ statusCode: 404, statusMessage: 'Note not found' })
  }

  return updated
})
