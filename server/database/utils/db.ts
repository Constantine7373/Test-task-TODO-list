import { drizzle } from 'drizzle-orm/postgres-js'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import type { H3Event } from 'h3'
import postgres from 'postgres'
import { note } from '../schemas/note'

const schema = { note }
let db: PostgresJsDatabase<typeof schema> | undefined

export function getDb(event: H3Event) {
  if (!db) {
    const { databaseUrl } = useRuntimeConfig(event)
    if (!databaseUrl) {
      throw new Error('NUXT_DATABASE_URL is required to connect to PostgreSQL')
    }

    db = drizzle(postgres(databaseUrl), { schema })
  }

  return db
}
