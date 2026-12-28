import { expect, it } from 'vitest'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync, unlinkSync, rmdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomBytes, createHmac } from 'node:crypto'
import { database, closeDatabase } from '@helix/database'
import { sources } from '@helix/shared'

// A unique database on the local test server. Never point the CLI at the app's own tables.
it.runIf(process.env.TEST_POSTGRES === '1' && !process.env.DATABASE_URL)(
  'imports a changed folder, preserves pseudonyms, audits rejections and rolls back failures',
  async () => {
    const admin = database().$client
    const name = 'fixture_' + randomBytes(10).toString('hex')
    const dir = mkdtempSync(join(tmpdir(), 'helix-fixture-'))
    const url =
      'postgresql://helix:' + readFileSync('.local/db-key', 'utf8').trim() + '@127.0.0.1:5449/' + name
    const key = randomBytes(32).toString('hex')
    const ids = Array.from({ length: 24 }, (_, i) => 'synthetic-ref-' + i)
    const files = {
      patients: [
        'Id,BIRTHDATE,GENDER,FIRST,ADDRESS',
        ...ids.map((id) => id + ',1990-02-15,F,private-name,private-street'),
      ],
      conditions: ['PATIENT,START,CODE', ...ids.map((id) => id + ',2025-03-01,44054006')],
      medications: [
        'PATIENT,START,CODE,DESCRIPTION',
        ...ids.map(
          (id, i) =>
            id +
            ',2023-03-01,860975,' +
            (i === 0
              ? 'Metformin 500mg / other 2 mg'
              : '24 HR Metformin hydrochloride 500 MG Extended Release Oral Tablet'),
        ),
      ],
      observations: [
        'PATIENT,DATE,CODE,VALUE,UNITS,TYPE',
        ...ids.map((id, i) => id + ',2023-03-02,4548-4,' + (i < 12 ? '6.1' : '5.7') + ',%,numeric'),
        'synthetic-ref-0,2023-03-02,4548-4,6.1,%,numeric',
        'private-id,2023-03-02,4548-4,6.1,%,numeric',
        'synthetic-ref-0,2023-02-29,4548-4,6.1,%,numeric',
        'synthetic-ref-0,2023-03-02,4548-4,6.1,mg/dL,numeric',
        'synthetic-ref-0,2023-03-02,4548-4,,%,numeric',
        'synthetic-ref-0,2023-03-02,72166-2,"test, ""quoted""",,text',
      ],
    }
    const run = (patientKey: string, ok = true, options: string[] = []) => {
      const child = spawnSync(
        process.execPath,
        ['--import', 'tsx', 'apps/cli/src/main.ts', '--input', dir, ...options],
        {
          windowsHide: true,
          encoding: 'utf8',
          env: { ...process.env, DATABASE_URL: url, PATIENT_KEY: patientKey },
        },
      )
      expect(child.status).toBe(ok ? 0 : 1)
      const output = child.stdout + child.stderr
      expect(output).not.toMatch(/private-|synthetic-ref-/)
      expect(output.includes(patientKey)).toBe(false)
      return output
    }
    const demo = () => {
      const child = spawnSync(process.execPath, ['--import', 'tsx', 'apps/cli/src/demo.ts'], {
        windowsHide: true,
        encoding: 'utf8',
        env: { ...process.env, DATABASE_URL: url },
      })
      expect(child.status).toBe(0)
      expect(child.stdout + child.stderr).not.toMatch(/private-|synthetic-ref-|[0-9a-f]{64}/)
      expect(child.stdout).toContain('Same pseudonym')
      expect(child.stdout).toContain('Incompatible unit')
      return child.stdout
    }
    await admin.query('create database ' + name)
    try {
      // Open an independent pool for the fixture without replacing the administrative connection.
      const { connectTo } = await import('@helix/database')
      const pool = connectTo(url).$client
      try {
        for (const source of sources)
          writeFileSync(join(dir, source + '.csv'), files[source].join('\r\n') + '\r\n')
        const digest = createHmac('sha256', key).update(ids[0]).digest('hex')
        for (let i = 1; i <= 2; i++) {
          expect(run(key, true, i === 1 ? ['--newOnly'] : [])).toContain('Research cohort 12')
          if (i === 1) {
            expect(run(key, false, ['--newOnly'])).toContain('No tables were replaced')
            expect((await pool.query('select id from helix.pipeline_runs')).rowCount).toBe(1)
          }
          const result = await pool.query('select * from helix.patients')
          expect(result.rows).toHaveLength(ids.length)
          expect(result.rows.some((p) => p.id === digest)).toBe(true)
          expect(JSON.stringify(result.rows)).not.toMatch(/private-|synthetic-ref-/)
          expect(
            (
              await pool.query('select distinct patient from helix.medications where patient=$1', [
                digest,
              ])
            ).rowCount,
          ).toBe(1)
          expect(
            (await pool.query('select category from helix.observations where category is not null'))
              .rows,
          ).toEqual([{ category: 'test, "quoted"' }])
          const logs = (await pool.query('select * from helix.rejection_logs order by run_id,record'))
            .rows
          expect(logs).toHaveLength(i * 5)
          expect(logs.slice(-5).map((l) => l.reason)).toEqual([
            'Duplicate row',
            'Unknown patient',
            'Invalid date',
            'Incompatible unit',
            'Missing lab value',
          ])
          expect(JSON.stringify(logs)).not.toMatch(/private-|synthetic-ref-/)
        }
        const report = demo()
        expect(report).toMatch(/Matching patients\s+→\s+12\b/)
        expect(report).toMatch(/Type 2 diabetes\s+→\s+24\b/)
        expect(report).toMatch(/HbA1c above 5.7%\s+→\s+12\b/)
        const changed = files.observations.slice(0, 10).join('\n')
        writeFileSync(join(dir, 'observations.csv'), changed)
        expect(run(randomBytes(32).toString('hex'))).toContain('Research cohort Suppressed')
        const withheld = demo()
        expect(withheld).toMatch(/Matching patients\s+→\s+Withheld/)
        expect(withheld).not.toContain('Starting population')
        expect((await pool.query('select id from helix.patients where id=$1', [digest])).rowCount).toBe(
          0,
        )
        writeFileSync(join(dir, 'observations.csv'), 'invalid,headers\n')
        expect(run(key, false)).toContain('Invalid headers')
        expect((await pool.query('select * from helix.pipeline_runs')).rowCount).toBe(3)
        expect((await pool.query('select * from helix.observations')).rowCount).toBe(9)
      } finally {
        await pool.end()
      }
    } finally {
      await admin.query('drop database ' + name)
      await closeDatabase()
      for (const source of sources) unlinkSync(join(dir, source + '.csv'))
      rmdirSync(dir)
    }
  },
  60_000,
)
