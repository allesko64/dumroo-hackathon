import Link from 'next/link'
import { ArrowRight, ShieldCheck, Database } from 'lucide-react'
import { latest } from '@helix/database'
import type { Summary } from '@helix/shared'
import { Breakdown, number } from '../../components/breakdown'

export const metadata = { title: 'Data quality' }
export const dynamic = 'force-dynamic'
export default async function Quality() {
  const run = await latest().catch(() => null)
  const summary = run?.summary as Summary | undefined
  if (!summary)
    return (
      <main className="wrap product">
        <h1>Data quality</h1>
        <p className="intro">
          No pipeline report available. Connect the database and import the synthetic dataset.
        </p>
        <Link className="btn w-fit" href="/docs">
          Read the setup guide <ArrowRight size={16} />
        </Link>
      </main>
    )
  if (summary.files.patients.accepted < 10)
    return (
      <main className="wrap product">
        <h1>Data quality</h1>
        <p className="intro">The population is too small to publish this report.</p>
      </main>
    )
  const counts = Object.values(summary.files)
  const total = counts.reduce((a, b) => a + b.total, 0)
  const accepted = counts.reduce((a, b) => a + b.accepted, 0)
  return (
    <main className="wrap product">
      <div className="title-row">
        <h1>Data quality</h1>
        <span className="tag">
          <Database size={16} />
          {summary.sample ? 'Generated demo dataset' : 'Latest import'}
        </span>
      </div>
      <p className="intro">
        Clinical records through{' '}
        {new Date(summary.lastDate + 'T00:00:00Z').toLocaleDateString('en-GB', {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
          timeZone: 'UTC',
        })}
        . {((100 * accepted) / total).toFixed(2)}% of source rows passed validation.
      </p>
      <div className="result-summary">
        <div>
          <span>Source records</span>
          <b>{number(total)}</b>
        </div>
        <div>
          <span>Accepted</span>
          <b>{number(accepted)}</b>
        </div>
        <div>
          <span>Removed</span>
          <b>{number(total - accepted)}</b>
        </div>
      </div>
      <div className="report-grid">
        <section className="panel">
          <h3>Records by source</h3>
          <Breakdown summary={summary} />
        </section>
        <section className="panel">
          <h3>Normalization</h3>
          <p>Each row can be affected by multiple rules.</p>
          {Object.entries(summary.changes).map(([name, n]) => (
            <div className="rule" key={name}>
              {name}
              <strong>{number(n)}</strong>
            </div>
          ))}
        </section>
      </div>
      <div className="notice panel">
        <ShieldCheck size={22} />
        Query results are withheld if fewer than 10 patients match or if they exclude a group of 1–9.
        <Link href="/docs" className="subtle">
          Details
        </Link>
      </div>
    </main>
  )
}
