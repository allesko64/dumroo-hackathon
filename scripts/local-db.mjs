import EmbeddedPostgres from 'embedded-postgres'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { resolve } from 'node:path'

mkdirSync('.local', { recursive: true })
const databaseDir = resolve('.local/postgres')
if (!existsSync('.local/db-key')) {
  writeFileSync('.local/db-key', randomBytes(32).toString('hex'), { mode: 0o600 })
}
const db = new EmbeddedPostgres({
  databaseDir,
  port: 5449,
  user: 'helix',
  password: readFileSync('.local/db-key', 'utf8'),
  authMethod: 'scram-sha-256',
  autoRehydrateSymlinks: true,
  persistent: true,
  initdbFlags: ['--encoding=UTF8', '--locale=C'],
  postgresFlags: ['-h', '127.0.0.1'],
})
if (!existsSync(databaseDir + '/PG_VERSION')) await db.initialise()
await db.start()
console.log('Helix database ready on localhost port 5449. Use Ctrl+C to stop.')
for (const signal of ['SIGINT', 'SIGTERM'])
  process.once(signal, async () => {
    await db.stop()
    process.exit()
  })
