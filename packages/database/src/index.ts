import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { drizzle } from 'drizzle-orm/node-postgres'
import { sql } from 'drizzle-orm'
import pg from 'pg'

function localConnection() {
  const root = process.cwd().replace(/[\\/]apps[\\/]web$/, '')
  const key = readFileSync(resolve(root, '.local', 'db-key'), 'utf8').trim()
  return 'postgresql://helix:' + key + '@127.0.0.1:5449/postgres'
}
export function connectTo(url: string) {
  const pool = new pg.Pool({
    connectionString: url,
    max: 4,
    connectionTimeoutMillis: 5000,
  })
  pool.on('error', () => console.error('Database connection lost.'))
  return drizzle(pool)
}
let connection: ReturnType<typeof connectTo> | undefined
export function database() {
  return (connection ??= connectTo(process.env.DATABASE_URL || localConnection()))
}
export async function closeDatabase() {
  if (connection) await connection.$client.end()
  connection = undefined
}
export async function latest() {
  const [record] = (
    await database().execute(
      sql`select summary, created_at from helix.pipeline_runs order by id desc limit 1`,
    )
  ).rows
  return record
}
