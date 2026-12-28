import { z } from 'zod'

export const sources = ['patients', 'conditions', 'medications', 'observations'] as const
export type Source = (typeof sources)[number]
export const diagnoses = {
  '44054006': 'Type 2 diabetes',
  '15777000': 'Prediabetes',
  '59621000': 'Hypertension',
  '55822004': 'Hyperlipidemia',
  '271737000': 'Anemia',
  '230690007': 'Stroke',
  '10509002': 'Acute bronchitis',
  '40055000': 'Chronic sinusitis',
  '444814009': 'Viral sinusitis',
}
export const drugs = [
  'metformin',
  'lisinopril',
  'hydrochlorothiazide',
  'amlodipine',
  'simvastatin',
  'warfarin',
  'digoxin',
  'verapamil',
  'clopidogrel',
  'aspirin',
  'amoxicillin',
  'ibuprofen',
  'atorvastatin',
] as const
export const labs = {
  '4548-4': { name: 'HbA1c', unit: '%', threshold: 5.7, bands: [6, 7] },
  '2339-0': { name: 'Glucose', unit: 'mg/dL', threshold: 100, bands: [110, 150] },
  '8480-6': { name: 'Systolic pressure', unit: 'mm[Hg]', threshold: 120, bands: [130, 150] },
  '8462-4': { name: 'Diastolic pressure', unit: 'mm[Hg]', threshold: 80, bands: [85, 95] },
  '2093-3': { name: 'Total cholesterol', unit: 'mg/dL', threshold: 200, bands: [220, 250] },
  '39156-5': { name: 'Body mass index', unit: 'kg/m2', threshold: 25, bands: [30, 35] },
  '29463-7': { name: 'Body weight', unit: 'kg', threshold: 60, bands: [70, 90] },
  '8867-4': { name: 'Heart rate', unit: '/min', threshold: 65, bands: [75, 90] },
}
export const operators = ['>', '>=', '<', '<=', '='] as const
export const querySchema = z
  .strictObject({
    diagnosis: z.enum(Object.keys(diagnoses) as (keyof typeof diagnoses)[]).nullable(),
    drug: z.enum(drugs).nullable(),
    age: z.number().int().min(0).max(120).nullable(),
    lab: z
      .strictObject({
        code: z.enum(Object.keys(labs) as (keyof typeof labs)[]),
        op: z.enum(operators),
        value: z.number().min(-10000).max(100000),
        timing: z.enum(['after', 'before', 'any']),
      })
      .nullable(),
    join: z.enum(['and', 'or']),
  })
  .refine(
    (q) => !q.lab || q.lab.timing === 'any' || q.drug !== null,
    'Select a medication for time comparisons.',
  )
export type Query = z.infer<typeof querySchema>
// The canvas, SQL predicates and explanation must follow the same order.
export const filterOrder = ['diagnosis', 'drug', 'age', 'lab'] as const
export type Filter = (typeof filterOrder)[number]
export function activeFilters(q: Query) {
  return filterOrder.filter((key) => q[key] !== null)
}
export const blank: Query = { diagnosis: null, drug: null, age: null, lab: null, join: 'and' }
export const standard: Query = {
  ...blank,
  diagnosis: '44054006',
  drug: 'metformin',
  age: 18,
  lab: { code: '4548-4', op: '>', value: 5.7, timing: 'after' },
}
export const templates: Record<string, Query> = {
  'Diabetes & metformin': standard,
  'Hypertension & lisinopril': {
    ...blank,
    diagnosis: '59621000',
    drug: 'lisinopril',
    lab: { code: '8480-6', op: '>', value: 120, timing: 'after' },
  },
  'Elevated cholesterol': { ...blank, lab: { code: '2093-3', op: '>', value: 200, timing: 'any' } },
  'All patients': blank,
}
export function describe(q: Query) {
  const terms = [
    q.diagnosis && diagnoses[q.diagnosis],
    q.drug && 'prescribed ' + q.drug,
    q.age !== null && 'age ' + q.age + '+ ' + (q.drug ? 'at first prescription' : 'at dataset end'),
    q.lab &&
      [
        labs[q.lab.code].name,
        q.lab.op,
        q.lab.value + (labs[q.lab.code].unit === '%' ? '%' : ' ' + labs[q.lab.code].unit),
        q.lab.timing === 'any' ? '' : q.lab.timing + ' the first prescription',
      ]
        .join(' ')
        .trim(),
  ].filter(Boolean)
  return terms.join(' ' + q.join.toUpperCase() + ' ') || 'All patients in the dataset'
}
export type Series = { label: string; count: number }[]
export type Explanation = {
  population: number
  steps: { filter: Filter; title: string; detail: string; count: number | null }[]
}
export type Result =
  | { suppressed: true }
  | {
      suppressed: false
      count: number
      explanation: Explanation
      percent: number | null
      ms: number
      age: Series | null
      gender: Series | null
      lab: Series | null
    }
export type Summary = {
  sample?: true
  files: Record<Source, { total: number; accepted: number }>
  rejected: Record<string, number>
  changes: Record<string, number>
  lastDate: string
}
export function newSummary(): Summary {
  return {
    files: Object.fromEntries(sources.map((s) => [s, { total: 0, accepted: 0 }])) as Summary['files'],
    rejected: {},
    changes: {},
    lastDate: '',
  }
}
