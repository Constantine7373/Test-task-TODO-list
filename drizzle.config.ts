import { existsSync } from 'node:fs'
import { env, loadEnvFile } from 'node:process'
import { defineConfig } from 'drizzle-kit'

if (existsSync('.env')) {
  loadEnvFile('.env')
}

const databaseUrl = env.NUXT_DATABASE_URL

export default defineConfig({
  dialect: 'postgresql',
  schema: './server/database/schemas/note.ts',
  out: './drizzle',
  ...(databaseUrl && { dbCredentials: { url: databaseUrl } }),
})
