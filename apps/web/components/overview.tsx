import Link from 'next/link'
import {
  ArrowUpRight,
  UsersRound,
  Pill,
  Activity,
  ClipboardPlus,
  TestTube2,
  Stethoscope,
  HeartPulse,
} from 'lucide-react'
import { sources, templates, type Summary } from '@helix/shared'

const icons = [UsersRound, ClipboardPlus, Pill, Activity]
const questions = [
  'How many adults with type 2 diabetes had HbA1c above 5.7% after starting metformin?',
  'How many patients with hypertension had systolic pressure above 120 mmHg after starting lisinopril?',
  'How many patients had a total cholesterol measurement above 200 mg/dL?',
]
export function DatasetStats({ summary }: { summary?: Summary }) {
  if (!summary)
    return (
      <div className="notice panel" role="status">
        Dataset totals are unavailable.{' '}
        <Link className="subtle" href="/quality">
          Check import status →
        </Link>
      </div>
    )
  if (summary.files.patients.accepted < 10)
    return <div className="notice panel">Dataset totals withheld for a small population.</div>
  return (
    <dl className="metrics" aria-label="Rows in the source files">
      {sources.map((name, i) => {
        const Icon = icons[i]
        return (
          <div key={name}>
            <dt>
              <Icon aria-hidden size={20} strokeWidth={1.65} />
              {name}
            </dt>
            <dd>{summary.files[name].total.toLocaleString('en-US')}</dd>
          </div>
        )
      })}
    </dl>
  )
}
const symbols = [TestTube2, HeartPulse, Stethoscope]
export function TemplateLinks() {
  return (
    <section className="templates">
      <h2>Start with a research question</h2>
      <div className="three">
        {Object.entries(templates)
          .slice(0, 3)
          .map(([name], i) => {
            const Icon = symbols[i]
            return (
              <Link className="panel template" key={name} href={'/workspace?template=' + i}>
                <div className="flex justify-between">
                  <Icon />
                  <ArrowUpRight size={18} />
                </div>
                <h3>{name}</h3>
                <p>{questions[i]}</p>
              </Link>
            )
          })}
      </div>
    </section>
  )
}
