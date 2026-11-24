import { asc } from 'drizzle-orm'
import type { Note } from '#shared/types/note'
import { note } from '../../database/schemas/note'
import { getDb } from '../../database/utils/db'

export default defineEventHandler(async (event): Promise<Note[]> => {
  return getDb(event).select().from(note).orderBy(asc(note.id))
})
