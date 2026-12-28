'use client'

import * as Dialog from '@radix-ui/react-dialog'
import { AlertCircle, ArrowUpRight, CircleCheck, LoaderCircle, ShieldCheck, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { blank, standard } from '@helix/shared'

const examples = [
  { name: 'Patient lookup', request: 'Find a patient by ID.', body: { ...blank, patient: 'example' } },
  { name: 'Invalid age', request: 'Set the minimum age to −5 years.', body: { ...blank, age: -5 } },
  {
    name: 'Missing medication',
    request: 'Check HbA1c after the first dose without choosing a drug.',
    body: { ...blank, lab: standard.lab },
  },
  {
    name: 'Small group',
    request: 'Run the diabetes and metformin query with a minimum age of 80.',
    body: { ...standard, age: 80 },
  },
]

type Outcome = { label: string; detail: string; protected: boolean }
async function check(example: (typeof examples)[number], signal: AbortSignal): Promise<Outcome> {
  try {
    const response = await fetch('/api/query', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(example.body),
      signal,
    })
    const data = await response.json()
    if (response.status === 400 && typeof data?.error === 'string')
      return { label: 'Rejected · 400', detail: data.error, protected: true }
    if (response.ok && data?.suppressed === true && Object.keys(data).length === 1)
      return {
        label: 'Withheld',
        detail: 'The query is valid, but the count could reveal a group of fewer than 10 patients.',
        protected: true,
      }
    if (response.ok && data?.suppressed === false)
      return {
        label: 'Allowed',
        detail: 'The API returned an aggregate for this dataset. This example did not trigger a block.',
        protected: false,
      }
    if (response.status === 429)
      return { label: 'Rate limited', detail: 'Wait a minute and try again.', protected: false }
  } catch {
    // A failed request is not a successful validation or privacy check.
  }
  return { label: 'Unavailable', detail: 'Could not verify this example. Try again.', protected: false }
}

function QueryChecksContent() {
  const [busy, setBusy] = useState(false)
  const [results, setResults] = useState<Outcome[]>([])
  const active = useRef<AbortController | null>(null)
  useEffect(() => () => active.current?.abort(), [])

  async function run() {
    const controller = new AbortController()
    active.current = controller
    setBusy(true)
    setResults([])
    const timeout = setTimeout(() => controller.abort(), 15000)
    const outcomes = await Promise.all(examples.map((example) => check(example, controller.signal)))
    clearTimeout(timeout)
    setResults(outcomes)
    setBusy(false)
  }

  return (
    <>
      <Dialog.Title asChild>
        <h3>Invalid query demo</h3>
      </Dialog.Title>
      <Dialog.Description>
        Test the live API with four examples. Your current query stays unchanged.
      </Dialog.Description>
      <Dialog.Close className="close" aria-label="Close demo">
        <X size={19} />
      </Dialog.Close>
      <ol aria-live="polite" aria-busy={busy}>
        {examples.map(({ name, request }, i) => {
          const result = results[i]
          return (
            <li key={name}>
              <div className="check-heading">
                <strong>{name}</strong>
                {result && (
                  <span className={result.protected ? 'check-pass' : 'check-warning'}>
                    {result.protected ? <CircleCheck size={14} /> : <AlertCircle size={14} />}
                    {result.label}
                  </span>
                )}
              </div>
              <p>{request}</p>
              {result && <p className="check-reason">{result.detail}</p>}
            </li>
          )
        })}
      </ol>
      <button type="button" className="btn primary" disabled={busy} onClick={run}>
        {busy ? <LoaderCircle className="spin" size={16} /> : <ShieldCheck size={16} />}
        {busy ? 'Checking…' : results.length ? 'Run again' : 'Run all 4 checks'}
      </button>
    </>
  )
}

export function QueryChecks() {
  return (
    <Dialog.Root>
      <Dialog.Trigger className="check-trigger">
        <ShieldCheck size={16} /> Try invalid queries <ArrowUpRight size={14} />
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="backdrop" />
        <Dialog.Content className="modal panel query-checks">
          <QueryChecksContent />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
