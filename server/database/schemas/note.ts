import { sql } from 'drizzle-orm'
import { check, integer, jsonb, pgTable, serial, text } from 'drizzle-orm/pg-core'
import { noteSchemaVersion } from '../../../shared/types/note'
import type { Note } from '../../../shared/types/note'

export const note = pgTable('note', {
  id: serial('id').primaryKey(),
  schemaVersion: integer('schema_version').notNull().default(noteSchemaVersion),
  title: text('title').notNull(),
  items: jsonb('items').$type<Note['items']>().notNull().default([]),
}, table => [
  check('note_has_content', sql`
    ${table.title} ~ '[^[:space:]]'
    or (jsonb_typeof(${table.items}) = 'array' and ${table.items} <> '[]'::jsonb)
  `),
])
