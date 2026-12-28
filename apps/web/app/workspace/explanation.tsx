import { ChevronDown, ListFilter, ShieldCheck } from 'lucide-react'
import type { Explanation, Query } from '@helix/shared'

const number = (n: number) => n.toLocaleString('en-US')

function changeLabel(previous: number | null, count: number | null) {
  if (previous === null || count === null) return null
  const change = count - previous
  if (!change) return 'No change'
  return number(Math.abs(change)) + (change > 0 ? ' added' : ' excluded')
}

export function QueryExplanation({
  explanation: { population, steps },
  join,
}: {
  explanation: Explanation
  join: Query['join']
}) {
  if (!steps.length)
    return (
      <p className="all-patients">
        No filters applied. All {number(population)} patients are counted once.
      </p>
    )
  const any = join === 'or' && steps.length > 1
  const hidden = steps.some((s) => s.count === null)
  return (
    <details open className="panel explanation" aria-label="Query explanation">
      <summary>
        <ListFilter size={19} aria-hidden />
        How we counted
        <ChevronDown size={18} aria-hidden />
      </summary>
      <p>
        {any
          ? `Of ${number(population)} patients, we count anyone matching at least one condition. Each step adds only new matches.`
          : `We start with ${number(population)} patients and keep those who meet every condition. Each patient counts once.`}
      </p>
      <ol aria-label="Filter steps">
        {steps.map(({ filter, title, detail, count }, i) => {
          const previous = i ? steps[i - 1].count : any ? 0 : population
          return (
            <li key={filter}>
              <span className="step-index" aria-hidden>
                {i + 1}
              </span>
              <div className="step-rule">
                <strong>{title}</strong>
                <p>{detail}</p>
              </div>
              {!hidden && count !== null && (
                <span className="step-track" aria-hidden>
                  <span style={{ width: (100 * count) / population + '%' }} />
                </span>
              )}
              <div className="step-total">
                {count === null ? (
                  <span>Withheld</span>
                ) : (
                  <>
                    <strong>
                      {number(count)}
                      <span className="sr-only"> patients</span>
                    </strong>
                    <span>{changeLabel(previous, count)}</span>
                  </>
                )}
              </div>
            </li>
          )
        })}
      </ol>
      {hidden && (
        <p className="step-privacy">
          <ShieldCheck size={16} aria-hidden />
          Intermediate counts are hidden because comparing steps could reveal a group of fewer than 10
          patients.
        </p>
      )}
    </details>
  )
}
