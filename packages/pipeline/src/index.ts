import { labs, newSummary, type Source } from '@helix/shared'
export type Raw = Record<string, string>
export type Clean = Record<string, string | number | null>
export type Rejection = { source: Source; record: number; reason: string }

function calendar(raw: string) {
  if (
    !/^\d{4}-\d\d-\d\d(?:[T ](?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-](?:[01]\d|2[0-3]):?[0-5]\d)?)?$/.test(
      raw,
    )
  )
    return null
  const day = raw.slice(0, 10)
  const year = Number(day.slice(0, 4)),
    month = Number(day.slice(5, 7)),
    date = Number(day.slice(8))
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
  const maxDay = month === 2 ? (leap ? 29 : 28) : [4, 6, 9, 11].includes(month) ? 30 : 31
  return year > 0 && month >= 1 && month <= 12 && date >= 1 && date <= maxDay ? day : null
}

const packs: Record<string, string> = {
  camila: 'norethindrone',
  errin: 'norethindrone',
  jolivette: 'norethindrone',
  kyleena: 'levonorgestrel',
  liletta: 'levonorgestrel',
  mirena: 'levonorgestrel',
  levora: 'levonorgestrel / ethinyl estradiol',
  seasonique: 'levonorgestrel / ethinyl estradiol',
  natazia: 'estradiol valerate / dienogest',
  nuvaring: 'etonogestrel / ethinyl estradiol',
  yaz: 'drospirenone / ethinyl estradiol',
  verzenio: 'abemaciclib',
  pulmozyme: 'dornase alfa',
  trinessa: 'norgestimate / ethinyl estradiol',
  ortho: 'norgestimate / ethinyl estradiol',
  norinyl: 'norethindrone / mestranol',
  estrostep: 'norethindrone acetate / ethinyl estradiol',
}
export function drugName(raw: string) {
  const name = raw.toLowerCase().trim().replace(/\s+/g, ' ')
  const brand = name.split(' ')[0]
  if (Object.hasOwn(packs, brand)) return packs[brand]
  return name
    .replace(/\[.*?\]/g, '')
    .replace(/^(?:nda\d+ |abuse-deterrent )?/, '')
    .replace(/^\d+(?:\.\d+)?\s*(?:hr|ml|actuat) /, '')
    .replace('acetaminophen/hydrocodone', 'acetaminophen / hydrocodone')
    .split(/\s+\/\s+|(?<=[a-z])\/(?=[a-z])(?!ml\b|hr\b|actuat\b)/)
    .map((item) =>
      item
        .split(/ \d+(?:\.\d+)?\s*(?:mg|mcg|g|unt|ml)\b/)[0]
        .replace(/ (?:hydrochloride|hydrocholoride|sodium|monohydrate|transdermal patch)$/, '')
        .trim(),
    )
    .join(' / ')
}

const units: Record<string, string> = Object.fromEntries(
  Object.entries(labs).map(([k, v]) => [k, v.unit]),
)
Object.assign(units, {
  '10834-0': 'g/L',
  '33914-3': 'mL/min/{1.73_m2}',
  '6768-6': 'U/L',
  '1742-6': 'U/L',
  '1920-8': 'U/L',
})

export class Pipeline {
  summary = newSummary()
  private normalizedDrugs = new Map<string, string>()
  private ids = new Map<string, string>()
  private seen = new Set<string>()
  private expectedUnits = new Map(Object.entries(units))
  private current?: Source
  constructor(
    private pseudonym: (id: string) => string,
    private fingerprint: (data: string) => string,
    private onReject: (entry: Rejection) => void,
  ) {}

  // Call once per source row, in file order. Only allowlisted columns cross the storage boundary.
  process(source: Source, raw: Raw): Clean | undefined {
    if (this.current !== source) {
      this.seen.clear()
      this.current = source
    }
    const stats = this.summary.files[source]
    stats.total++
    const fail = (reason: string) => {
      const counts = this.summary.rejected
      counts[reason] = (counts[reason] || 0) + 1
      this.onReject({ source, record: stats.total, reason })
      return undefined
    }
    const change = (key: string) => {
      const counts = this.summary.changes
      counts[key] = (counts[key] || 0) + 1
    }
    const fingerprint = this.fingerprint(JSON.stringify(raw))
    if (this.seen.has(fingerprint)) return fail('Duplicate row')
    this.seen.add(fingerprint)
    const patient = source === 'patients'
    const observation = source === 'observations'
    const ref = (patient ? raw.Id : raw.PATIENT)?.trim()
    if (!ref) return fail('Missing patient ID')
    const id = patient ? this.pseudonym(ref) : this.ids.get(ref)
    if (!id) return fail('Unknown patient')
    if (patient && this.ids.has(ref)) return fail('Conflicting patient ID')
    const date = (patient ? raw.BIRTHDATE : observation ? raw.DATE : raw.START)?.trim()
    const start = calendar(date || '')
    if (!start) return fail('Invalid date')
    const endText = (patient ? raw.DEATHDATE : observation ? '' : raw.STOP)?.trim()
    const stop = endText ? calendar(endText) : null
    if (endText && (!stop || stop < start)) return fail('Invalid end date')
    const code = raw.CODE?.trim()
    if (!patient && !code) return fail('Missing clinical code')
    let row: Clean
    if (patient) {
      this.ids.set(ref, id)
      const gender = raw.GENDER?.trim().toUpperCase()
      row = { id, birth: start, gender: ['F', 'M'].includes(gender) ? gender : null }
      change('Patient identities replaced')
    } else if (observation) {
      const value = raw.VALUE?.trim()
      if (!value) return fail('Missing lab value')
      const numeric = raw.TYPE?.trim().toLowerCase() !== 'text'
      if (numeric && !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value))
        return fail('Invalid lab value')
      const number = numeric ? Number(value) : null
      if (numeric && !Number.isFinite(number)) return fail('Invalid lab value')
      if (!numeric && Object.hasOwn(units, code)) return fail('Invalid lab value')
      let unit = raw.UNITS?.trim() || ''
      let result = number
      if (code === '10834-0' && unit === 'g/dL' && number !== null) {
        result = number * 10
        unit = 'g/L'
      }
      if (['6768-6', '1742-6', '1920-8'].includes(code) && unit === '[iU]/L') unit = 'U/L'
      // This source spells the normalization basis out in the description instead of the unit.
      if (
        code === '33914-3' &&
        unit === 'mL/min' &&
        raw.DESCRIPTION === 'Glomerular filtration rate/1.73 sq M.predicted'
      )
        unit = 'mL/min/{1.73_m2}'
      if (this.expectedUnits.has(code) && unit !== this.expectedUnits.get(code))
        return fail('Incompatible unit')
      if (result !== null && !Number.isFinite(result)) return fail('Invalid lab value')
      if (!this.expectedUnits.has(code)) this.expectedUnits.set(code, unit)
      if (unit !== (raw.UNITS || '')) change('Lab units normalized')
      row = {
        patient: id,
        day: start,
        code,
        result,
        unit: unit || null,
        category: numeric ? null : value,
      }
    } else {
      row = { patient: id, day: start, stop, code }
      if (source === 'medications') {
        const description = raw.DESCRIPTION || ''
        const drug = this.normalizedDrugs.get(description) ?? drugName(description)
        if (this.normalizedDrugs.size < 5000) this.normalizedDrugs.set(description, drug)
        if (!drug) return fail('Missing drug name')
        row.drug = drug
        if (drug !== raw.DESCRIPTION) change('Drug names standardized')
      }
    }
    if (date !== start || (endText && endText !== stop)) change('Timestamps converted to dates')
    if (!observation && !patient && !stop) change('Open-ended records')
    if (observation && !row.unit) change('Unitless observations')
    if (start > this.summary.lastDate) this.summary.lastDate = start
    stats.accepted++
    return row
  }
}
