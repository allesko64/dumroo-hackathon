import { Readable } from 'node:stream'
import { labs, type Source } from '@helix/shared'

// Invented cases using the four input formats and the editor's clinical vocabulary.
// No source files or database reads. Include boundaries that make the steps visible.
export function sampleFiles() {
  const rows: Record<Source, string[]> = {
    patients: ['Id,BIRTHDATE,GENDER'],
    conditions: ['PATIENT,START,CODE'],
    medications: ['PATIENT,START,CODE,DESCRIPTION'],
    observations: ['PATIENT,DATE,CODE,VALUE,UNITS,TYPE'],
  }
  for (let i = 0; i < 180; i++) {
    const id = 'example-' + i
    const age = i < 4 ? 82 : i < 8 ? 21 : i >= 64 && i < 80 ? 16 : [34, 51, 69][i % 3]
    rows.patients.push(`${id},${2022 - age}-01-01,${i % 2 ? 'M' : 'F'}`)
    if (i < 96) rows.conditions.push(`${id},2021-07-01,44054006`)
    if (i < 80) rows.medications.push(`${id},2022-04-01,860975,Metformin 500 MG Oral Tablet`)
    if (i >= 60) rows.conditions.push(`${id},2021-02-14,59621000`)
    if (i >= 84) rows.medications.push(`${id},2022-04-01,314076,Lisinopril 10 MG Oral Tablet`)
    const observation = (code: keyof typeof labs, value: number, day = '2023-03-08') => {
      rows.observations.push(`${id},${day},${code},${value},${labs[code].unit},numeric`)
    }
    observation('4548-4', [5.9, 6.3, 7.4][i % 3], '2022-03-10')
    observation('4548-4', i % 64 < 48 ? [5.9, 6.3, 7.4][i % 3] : 5.7)
    observation('8480-6', [117, 125, 138, 155][i % 4])
    observation('2093-3', [175, 209, 238, 263][i % 4])
    observation('2339-0', 85 + (i % 80))
    observation('8462-4', 68 + (i % 30))
    observation('39156-5', 20 + (i % 20))
    observation('29463-7', 55 + (i % 48))
    observation('8867-4', 60 + (i % 40))
  }
  // Exercise the same removal report as the full importer.
  rows.observations.push(
    rows.observations[1],
    'example-0,2023-02-31,4548-4,6.1,%,numeric',
    'example-0,2023-03-08,4548-4,6.1,mg/dL,numeric',
    'unknown,2023-03-08,4548-4,6.1,%,numeric',
  )
  return (source: Source) => Readable.from([rows[source].join('\n') + '\n'])
}
