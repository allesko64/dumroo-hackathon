import { expect, it } from 'vitest'
import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { closeDatabase, connectTo, database } from '@helix/database'

it.runIf(process.env.TEST_POSTGRES === '1' && !process.env.DATABASE_URL)(
  'creates a labelled sample without any source files and refuses to replace it',
  async () => {
    const admin = database().$client
    const name = 'sample_' + randomBytes(10).toString('hex')
    const url =
      'postgresql://helix:' + readFileSync('.local/db-key', 'utf8').trim() + '@127.0.0.1:5449/' + name
    const env = { ...process.env, PATIENT_KEY: randomBytes(32).toString('hex'), DATABASE_URL: url }
    const run = (...args: string[]) =>
      spawnSync(process.execPath, ['--import', 'tsx', 'apps/cli/src/main.ts', '--sample', ...args], {
        windowsHide: true,
        encoding: 'utf8',
        env,
      })
    await admin.query('create database ' + name)
    const db = connectTo(url).$client
    try {
      expect(run('--input', 'unused').status).toBe(1)
      const result = run()
      expect(result.status).toBe(0)
      expect(result.stdout).not.toMatch(/example-|[0-9a-f]{64}/)
      expect(run().stderr).toContain('No tables were replaced')
      const { rows } = await db.query('select summary from helix.pipeline_runs')
      expect(rows).toHaveLength(1)
      expect(rows[0].summary).toMatchObject({
        sample: true,
        files: { patients: { total: 180, accepted: 180 } },
        rejected: {
          'Invalid date': 1,
          'Duplicate row': 1,
          'Unknown patient': 1,
          'Incompatible unit': 1,
        },
      })
    } finally {
      await db.end()
      await admin.query('drop database ' + name)
      await closeDatabase()
    }
  },
  30_000,
)
