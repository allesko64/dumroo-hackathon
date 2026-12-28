import { createReadStream, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { randomBytes } from 'node:crypto'
import { pipeline as streamTo } from 'node:stream/promises'
import { parse } from 'csv-parse'
import unzipper from 'unzipper'
import { from as copyFrom } from 'pg-copy-streams'
import { database, closeDatabase } from '@helix/database'
import type { Raw, Rejection } from '@helix/pipeline'
import { createPipeline } from './pipeline'
import { sampleFiles } from './sample'
import { sources, standard, type Source } from '@helix/shared'
import { research } from '@helix/query-engine'

function secret() {
  if (process.env.PATIENT_KEY && process.env.PATIENT_KEY.length >= 32) return process.env.PATIENT_KEY
  if (process.env.DATABASE_URL || process.env.PATIENT_KEY)
    throw new Error('Set PATIENT_KEY to a private random value of at least 32 characters.')
  mkdirSync('.local', { recursive: true })
  if (!existsSync('.local/patient-key'))
    writeFileSync('.local/patient-key', randomBytes(32).toString('hex'), { mode: 0o600 })
  const key = readFileSync('.local/patient-key', 'utf8').trim()
  if (key.length < 32) throw new Error('Set PATIENT_KEY or restore the local patient key.')
  return key
}
const required: Record<Source, string[]> = {
  patients: ['Id', 'BIRTHDATE'],
  conditions: ['START', 'PATIENT', 'CODE'],
  medications: ['START', 'PATIENT', 'CODE', 'DESCRIPTION'],
  observations: ['DATE', 'PATIENT', 'CODE', 'VALUE', 'UNITS'],
}
const columns = {
  patients: ['id', 'birth', 'gender'],
  conditions: ['patient', 'day', 'stop', 'code'],
  medications: ['patient', 'day', 'stop', 'code', 'drug'],
  observations: ['patient', 'day', 'code', 'result', 'unit', 'category'],
}
function script(file: string) {
  return readFileSync(
    new URL('../../../packages/database/src/' + file + '.sql', import.meta.url),
    'utf8',
  )
}
// PostgreSQL CSV distinguishes an unquoted NULL from an empty quoted field.
function csv(value: string | number | null) {
  if (value === null) return ''
  const text = String(value)
  return !text || /[",\r\n]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text
}

async function ingest(input: string | undefined, newOnly: boolean) {
  const key = secret()
  const zip = input && input.toLowerCase().endsWith('.zip') ? await unzipper.Open.file(input) : null
  const sampleCsv = input ? null : sampleFiles()
  const errors: Rejection[] = []
  const pipeline = createPipeline(key, errors)
  if (!input) pipeline.summary.sample = true
  const client = await database().$client.connect()
  try {
    await client.query('BEGIN')
    // On a first deployment, fail atomically if another import already owns this schema.
    if (newOnly) await client.query('CREATE SCHEMA helix')
    await client.query(script('schema'))
    if (!newOnly) await client.query(script('replace'))
    const {
      rows: [run],
    } = await client.query("insert into helix.pipeline_runs(summary) values('{}') returning id")
    for (const source of sources) {
      const filename = source + '.csv'
      if (input && !zip && !existsSync(join(input, filename))) throw new Error('Missing ' + filename)
      const file = !input
        ? sampleCsv!(source)
        : zip
          ? zip.files.find((f) => f.path.split('/').pop() === filename)?.stream()
          : createReadStream(join(input, filename))
      if (!file) throw new Error('Missing ' + filename)
      let header = false
      const parser = parse({
        bom: true,
        columns: (names: string[]) => {
          if (
            new Set(names).size !== names.length ||
            !required[source].every((field) => names.includes(field))
          )
            throw new Error('Invalid headers in ' + filename)
          header = true
          return names
        },
      })
      const fields = columns[source]
      // Only fixed source and column names enter the COPY command. Values use its data stream.
      const copy = 'copy helix.' + source + ' (' + fields.join(',') + ') from stdin with (format csv)'
      let rows: string[] = []
      async function flush() {
        if (rows.length) {
          await streamTo([rows.join('\n') + '\n'], client.query(copyFrom(copy)))
          rows = []
        }
        if (errors.length) {
          await client.query(
            `insert into helix.rejection_logs select $1,source,record,reason
          from jsonb_to_recordset($2::jsonb) as e(source text,record int,reason text)`,
            [run.id, JSON.stringify(errors)],
          )
          errors.length = 0
        }
      }
      file.on('error', (e: Error) => parser.destroy(e)).pipe(parser)
      for await (const raw of parser) {
        const clean = pipeline.process(source, raw as Raw)
        if (clean) rows.push(fields.map((field) => csv(clean[field])).join(','))
        if (rows.length >= 10000 || errors.length >= 1000) await flush()
      }
      if (!header || (source === 'patients' && !pipeline.summary.files.patients.accepted))
        throw new Error('No usable data in ' + filename)
      await flush()
      console.log(source, pipeline.summary.files[source])
    }
    await client.query(script('indexes'))
    await client.query('update helix.pipeline_runs set summary=$1 where id=$2', [
      pipeline.summary,
      run.id,
    ])
    await client.query('COMMIT')
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
  console.log('Removed', pipeline.summary.rejected, 'Changes', pipeline.summary.changes)
}

const { values } = parseArgs({
  options: {
    input: { type: 'string' },
    newOnly: { type: 'boolean' },
    sample: { type: 'boolean' },
  },
})
const { input, sample } = values
if (!!input === !!sample) throw new Error('Choose either --input <folder or ZIP> or --sample.')
const newOnly = !!(sample || values.newOnly)
let committed = false
try {
  await ingest(input, newOnly)
  committed = true
  const answer = await research(standard)
  console.log('Research cohort', answer.suppressed ? 'Suppressed' : answer.count)
} catch (error) {
  // Avoid logging PostgreSQL parameters, raw values and source identifiers.
  const message = error instanceof Error ? error.message : ''
  const detail =
    newOnly && error instanceof Error && 'code' in error && error.code === '42P06'
      ? 'The helix schema already exists. No tables were replaced.'
      : /^(Set PATIENT_KEY|Missing |Invalid headers|No usable data)/.test(message)
        ? message
        : 'Check the database and CSV format.'
  console.error(committed ? 'Import committed, but research query failed.' : 'Pipeline failed.', detail)
  process.exitCode = 1
} finally {
  await closeDatabase()
}
