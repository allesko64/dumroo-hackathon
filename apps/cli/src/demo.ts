import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { closeDatabase } from '@helix/database'
import type { Rejection } from '@helix/pipeline'
import { minimum, release } from '@helix/privacy'
import { research } from '@helix/query-engine'
import { describe, querySchema, standard } from '@helix/shared'
import { createPipeline } from './pipeline'

// This single-person fixture uses a throwaway key and never reaches the database.
function checkInputs() {
  const rejected: Rejection[] = []
  const key = randomBytes(32).toString('hex')
  const pipeline = createPipeline(key, rejected)
  const ref = randomUUID()
  const source = { Id: ref, BIRTHDATE: '1982-02-02', FIRST: 'Example', ADDRESS: 'Test Street' }
  const patient = pipeline.process('patients', source)
  assert.ok(patient && typeof patient.id === 'string' && patient.id !== ref)
  assert.deepEqual(Object.keys(patient).sort(), ['birth', 'gender', 'id'])
  assert.equal(createPipeline(key, []).process('patients', source)?.id, patient.id)
  console.log('Import the patient twice  →  Same pseudonym, name and address removed')
  const lab = { PATIENT: ref, DATE: '2024-02-29', CODE: '4548-4', VALUE: '6.4', UNITS: '%' }
  const valid = pipeline.process('observations', lab)
  assert.equal(valid?.patient, patient.id)
  console.log('Valid HbA1c measurement   →  Accepted')
  const cases = [
    ['Repeat the same row', lab, 'Duplicate row'],
    ['Use February 31', { ...lab, DATE: '2024-02-31' }, 'Invalid date'],
    ['Give HbA1c in mg/dL', { ...lab, UNITS: 'mg/dL' }, 'Incompatible unit'],
    ['Remove the result', { ...lab, VALUE: '' }, 'Missing lab value'],
    ['Use an unknown patient', { ...lab, PATIENT: randomUUID() }, 'Unknown patient'],
  ] as const
  for (const [i, [label, row, reason]] of cases.entries()) {
    assert.equal(pipeline.process('observations', row), undefined)
    assert.deepEqual(rejected[i], { source: 'observations', record: i + 2, reason })
    console.log(label.padEnd(25), '→  Rejected ·', rejected[i].reason)
  }
  assert.equal(rejected.length, cases.length)
  assert.equal(pipeline.summary.files.observations.accepted, 1)
  assert.equal(querySchema.safeParse({ ...standard, patient: ref }).success, false)
  console.log('Filter by patient ID      →  Rejected')
  const groups = { age: {}, gender: {}, lab: {} }
  assert.deepEqual(release(minimum - 1, 100, 0, groups), { suppressed: true })
  assert.deepEqual(release(99, 100, 0, groups), { suppressed: true })
  console.log('Small group or complement →  Withheld')
}

try {
  console.log('Imported dataset')
  console.log(describe(standard))
  const result = await research(standard)
  if (!result.suppressed) {
    const { population, steps } = result.explanation
    console.log('Starting population  → ', population)
    for (const step of steps) console.log(step.title, ' → ', step.count ?? 'Withheld')
  }
  console.log('Matching patients  → ', result.suppressed ? 'Withheld' : result.count)
  console.log('\nSynthetic checks in memory')
  checkInputs()
} catch (error) {
  // Assertion diagnostics and database errors can contain input data.
  console.error(
    error instanceof assert.AssertionError
      ? 'Demo check failed. Run the test suite for details.'
      : 'Could not run the demo. Check the database connection and import the dataset first.',
  )
  process.exitCode = 1
} finally {
  await closeDatabase()
}
