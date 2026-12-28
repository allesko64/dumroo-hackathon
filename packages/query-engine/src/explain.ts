import { activeFilters, diagnoses, labs, type Explanation, type Filter, type Query } from '@helix/shared'

const comparisons = {
  '>': 'above',
  '>=': 'at least',
  '<': 'below',
  '<=': 'at most',
  '=': 'equal to',
}

// Describe only active filters. A prescription anchors timing even in an OR query.
function describeFilter(q: Query, filter: Filter) {
  switch (filter) {
    case 'diagnosis':
      return {
        title: diagnoses[q.diagnosis!],
        detail: `A diagnosis on any date qualifies. SNOMED ${q.diagnosis}.`,
      }
    case 'drug':
      return {
        title: `Prescribed ${q.drug}`,
        detail:
          q.join === 'or' && (q.age !== null || (q.lab && q.lab.timing !== 'any'))
            ? 'This prescription alone qualifies. Later checks tied to its date cannot add new patients.'
            : 'Use the earliest prescription, including combination medicines.',
      }
    case 'age':
      return {
        title: `Age ${q.age} or older`,
        detail: q.drug
          ? `Age in completed years on the first ${q.drug} prescription date.`
          : 'Age in completed years on the latest date in the dataset.',
      }
    case 'lab': {
      const { code, op, value, timing } = q.lab!
      const { name, unit } = labs[code]
      const when =
        timing === 'any'
          ? 'on any date'
          : `on a ${timing === 'after' ? 'later' : 'earlier'} day than the first ${q.drug} prescription`
      return {
        title: `${name} ${comparisons[op]} ${value}${unit === '%' ? '' : ' '}${unit}`,
        detail: `At least one result ${when}. LOINC ${code}.`,
      }
    }
  }
}

export function explain(q: Query, population: number, counts: (number | null)[]): Explanation {
  const steps = activeFilters(q).map((filter, i) => ({
    filter,
    ...describeFilter(q, filter),
    count: counts[i],
  }))
  return { population, steps }
}
