import { eq } from 'drizzle-orm'
import type { Note } from '#shared/types/note'
import { note } from '../../database/schemas/note'
import { getDb } from '../../database/utils/db'
import { getNoteId } from '../../utils/note-request'

export default defineEventHandler(async (event): Promise<Note> => {
  const id = getNoteId(event)
  const [deleted] = await getDb(event).delete(note).where(eq(note.id, id)).returning()

  if (!deleted) {
    throw createError({ statusCode: 404, statusMessage: 'Note not found' })
  }

  return deleted
})
