import { it, expect, describe } from 'vitest'
import { Pipeline, drugName, type Rejection } from '@helix/pipeline'
import { release } from '@helix/privacy'
import { querySchema, standard } from '@helix/shared'

const patient = { Id: 'fixture', BIRTHDATE: '1982-02-02', FIRST: 'private', SSN: 'omit' }
const obs = {
  PATIENT: patient.Id,
  DATE: '2024-02-29T23:30:00-08:00',
  VALUE: '6.4',
  CODE: '4548-4',
  UNITS: '%',
  TYPE: 'numeric',
}

function example() {
  const rejected: Rejection[] = []
  const pipeline = new Pipeline(
    () => 'opaque',
    (s) => s,
    (r) => rejected.push(r),
  )
  const p = pipeline.process('patients', patient)
  return { pipeline, rejected, p }
}

describe('Clinical import', () => {
  it('links by pseudonym and keeps written calendar days', () => {
    const { pipeline, p } = example()
    expect(p).toEqual({ id: 'opaque', birth: '1982-02-02', gender: null })
    expect(pipeline.process('observations', obs)).toMatchObject({
      patient: 'opaque',
      day: '2024-02-29',
      result: 6.4,
    })
  })
  it('supports open-ended medication starts and generic names', () => {
    expect(drugName('24 HR Metformin hydrochloride 500 MG Extended Release Oral Tablet')).toBe(
      'metformin',
    )
    expect(
      example().pipeline.process('medications', {
        START: '2024-01-01',
        PATIENT: patient.Id,
        CODE: '860975',
        DESCRIPTION: 'Metformin',
      }),
    ).toMatchObject({ drug: 'metformin', stop: null })
  })
  it.each([
    [{ PATIENT: 'missing' }, 'Unknown patient'],
    [{ DATE: '2023-02-29' }, 'Invalid date'],
    [{ DATE: '2023-02-28T23:59:00+01:83' }, 'Invalid date'],
    [{ DATE: '1900-02-29' }, 'Invalid date'],
    [{ DATE: '2024-04-31' }, 'Invalid date'],
    [{ VALUE: '0x0f' }, 'Invalid lab value'],
    [{ VALUE: '1e309' }, 'Invalid lab value'],
    [{ DATE: '2023-02-20T25:00:00Z' }, 'Invalid date'],
    [{ UNITS: 'mg/dL' }, 'Incompatible unit'],
    [{ VALUE: ' ' }, 'Missing lab value'],
    [{ VALUE: 'bad' }, 'Invalid lab value'],
  ] as const)('sanitizes an invalid row %j', (input, reason) => {
    const { pipeline, rejected } = example()
    expect(pipeline.process('observations', { ...obs, ...input })).toBeUndefined()
    expect(rejected).toEqual([{ source: 'observations', record: 1, reason }])
  })
  it('preserves different tests on the same day but rejects identical input', () => {
    const { pipeline, rejected } = example()
    pipeline.process('observations', obs)
    pipeline.process('observations', obs)
    pipeline.process('observations', { ...obs, VALUE: '6.7' })
    expect(pipeline.summary.files.observations).toEqual({ total: 3, accepted: 2 })
    expect(rejected[0].reason).toBe('Duplicate row')
  })
  it('reports each removed observation once with its source record number', () => {
    const { pipeline, rejected } = example()
    for (const row of [
      obs,
      obs,
      { ...obs, PATIENT: 'missing' },
      { ...obs, DATE: '2024-02-31' },
      { ...obs, UNITS: 'mg/dL' },
      { ...obs, VALUE: '' },
    ])
      pipeline.process('observations', row)
    expect(pipeline.summary.files.observations).toEqual({ total: 6, accepted: 1 })
    expect(Object.keys(pipeline.summary.rejected)).toHaveLength(5)
    expect(rejected.map((row) => row.record)).toEqual([2, 3, 4, 5, 6])
  })
  it('handles known aliases without accepting ambiguous units', () => {
    const { pipeline } = example()
    expect(
      pipeline.process('observations', { ...obs, CODE: '10834-0', VALUE: '2', UNITS: 'g/dL' }),
    ).toMatchObject({ result: 20, unit: 'g/L' })
    const rate = { ...obs, CODE: '33914-3', UNITS: 'mL/min' }
    expect(pipeline.process('observations', rate)).toBeUndefined()
    expect(
      pipeline.process('observations', {
        ...rate,
        DESCRIPTION: 'Glomerular filtration rate/1.73 sq M.predicted',
      }),
    ).toMatchObject({ unit: 'mL/min/{1.73_m2}' })
  })
})
describe('Public results', () => {
  const groups = { age: { young: 1, older: 18 }, gender: { female: 10, male: 10 }, lab: {} }
  it('returns no details below the threshold, including zero', () => {
    for (const n of [0, 1, 9]) expect(release(n, 100, 123, groups)).toEqual({ suppressed: true })
  })
  it('hides distributions containing a small group', () => {
    expect(release(10, 100, 100, groups).suppressed).toBe(false)
    expect(release(20, 100, 100, groups)).toMatchObject({
      age: null,
      gender: [
        { label: 'female', count: 10 },
        { label: 'male', count: 10 },
      ],
    })
  })
  it('requires a valid anchor and rejects patient selectors', () => {
    expect(querySchema.safeParse(standard).success).toBe(true)
    for (const q of [
      { ...standard, drug: null },
      { ...standard, patient: 'fixture' },
      { ...standard, age: -1 },
    ])
      expect(querySchema.safeParse(q).success).toBe(false)
  })
})
