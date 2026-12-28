'use client'
import { BarChart, Bar, ResponsiveContainer, XAxis, Tooltip, LabelList } from 'recharts'
import { ShieldCheck, UsersRound, ChartPie, Timer } from 'lucide-react'
import { useRef, useEffect } from 'react'
import { scrollToResult } from '../../components/feedback'
import { labs, type Series, type Query, type Result } from '@helix/shared'
import { QueryExplanation } from './explanation'

function Chart({ name, series }: { name: string; series: Series | null }) {
  const order = ['Under 18', '18–44', '45–64', '65+', 'Unknown']
  const rank = (label: string) =>
    label.startsWith('<') ? 0 : label.startsWith('≥') ? 2 : label === 'No match' ? 3 : 1
  const group = series
    ?.slice()
    .sort((a, b) =>
      name.startsWith('Age')
        ? order.indexOf(a.label) - order.indexOf(b.label)
        : rank(a.label) - rank(b.label),
    )
  return (
    <div className="panel chart">
      <h3>{name}</h3>
      {group ? (
        <>
          <ul className="sr-only">
            {group.map((g) => (
              <li key={g.label}>
                {g.label} — {g.count} patients
              </li>
            ))}
          </ul>
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={group} margin={{ left: 0, right: 0, top: 26, bottom: 0 }}>
              <XAxis
                dataKey="label"
                fontSize={12}
                interval={0}
                stroke="#a2a8a9"
                tickLine={false}
                axisLine={false}
              />
              <Tooltip
                cursor={{ fill: '#ffffff0b' }}
                contentStyle={{ background: '#181b1e', border: '1px solid #444', borderRadius: 8 }}
              />
              <Bar
                dataKey="count"
                name="Patients"
                isAnimationActive={false}
                fill={name === 'Gender' ? '#a3c0ea' : name.startsWith('Peak') ? '#dbba91' : '#89cfc4'}
                maxBarSize={54}
                radius={[6, 6, 0, 0]}
              >
                <LabelList dataKey="count" position="top" fill="#eee" fontSize={13} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </>
      ) : (
        <p>
          <ShieldCheck size={20} />
          Distribution hidden because a group has fewer than 10 patients.
        </p>
      )}
    </div>
  )
}
export function Results({ result: r, query: q }: { result: Result; query: Query }) {
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    scrollToResult(root.current)
  }, [r])
  if (r.suppressed)
    return (
      <div ref={root} className="panel notice">
        <ShieldCheck />
        Result withheld. This query would reveal a group of fewer than 10 patients. Try changing the
        filters.
      </div>
    )
  return (
    <div ref={root} className="results" role="region" aria-label="Query results">
      <div className="results-title">
        <h2>Query results</h2>
        <span className="tag">
          <ShieldCheck size={16} />
          Aggregates only
        </span>
      </div>
      <div className="result-summary">
        <div>
          <span>
            <UsersRound size={16} />
            Matching patients
          </span>
          <b>{r.count.toLocaleString()}</b>
        </div>
        {r.percent !== null && (
          <div>
            <span>
              <ChartPie size={16} />
              Population share
            </span>
            <b>{r.percent}%</b>
          </div>
        )}
        <div>
          <span>
            <Timer size={16} />
            Query time
          </span>
          <b>{r.ms} ms</b>
        </div>
      </div>
      <QueryExplanation explanation={r.explanation} join={q.join} />
      <div
        className="three"
        style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,270px),1fr))' }}
      >
        <Chart name={'Age at ' + (q.drug ? 'first dose' : 'dataset end')} series={r.age} />
        <Chart name="Gender" series={r.gender} />
        {q.lab && (
          <Chart
            name={'Peak matching ' + labs[q.lab.code].name + ' (' + labs[q.lab.code].unit + ')'}
            series={r.lab}
          />
        )}
      </div>
    </div>
  )
}
