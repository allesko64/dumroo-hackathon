'use client'
import { useEffect, useRef, useState } from 'react'
import { createStore, useStore } from 'zustand'
import * as Dialog from '@radix-ui/react-dialog'
import { Bookmark, Play, RotateCcw, Trash2, X, Plus, Check, Network } from 'lucide-react'
import {
  describe,
  diagnoses,
  drugs,
  labs,
  operators,
  querySchema,
  templates,
  standard,
  type Query,
  type Result,
} from '@helix/shared'
import { Canvas, labels, parts, type Part } from './canvas'
import { QueryChecks } from './query-checks'
import dynamic from 'next/dynamic'
import { Loading, scrollToResult } from '../../components/feedback'
const Results = dynamic(() => import('./results').then((m) => m.Results), {
  loading: () => <Loading label="Preparing charts" />,
})

function canvasFor(initial: Query) {
  return createStore<{ active: Part | 'join'; select: (active: Part | 'join') => void }>((set) => ({
    active: parts.find((p) => initial[p] !== null) ?? 'join',
    select: (active) => set({ active }),
  }))
}
type Saved = { name: string; query: Query }
const storageKey = 'helix.queries.v1'
function readSaved(): Saved[] {
  try {
    const rows = JSON.parse(localStorage.getItem(storageKey) || '[]')
    return rows.filter(
      (s: Saved) => typeof s.name === 'string' && querySchema.safeParse(s.query).success,
    )
  } catch {
    return []
  }
}

export function Workspace({ initial, sample }: { initial: Query; sample: boolean }) {
  const [query, setQuery] = useState(initial)
  const [canvas] = useState(() => canvasFor(initial))
  const { active, select } = useStore(canvas)
  const [ready, setReady] = useState(false)
  const [saved, setSaved] = useState<Saved[]>([])
  const [name, setName] = useState('')
  const [dialog, setDialog] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [result, setResult] = useState<Result>()
  const [layout, setLayout] = useState(0)
  const badAge = query.age !== null && (!Number.isInteger(query.age) || query.age < 0 || query.age > 120)
  const badLab =
    query.lab !== null &&
    (!Number.isFinite(query.lab.value) || query.lab.value < -10000 || query.lab.value > 100000)
  const invalid = badAge || badLab
  const output = useRef<HTMLDivElement>(null)
  const controller = useRef<AbortController | null>(null)
  useEffect(() => {
    setSaved(readSaved())
    setReady(true)
  }, [])
  useEffect(() => {
    if (error) scrollToResult(output.current)
  }, [error])
  useEffect(() => () => controller.current?.abort(), [])
  const options = [...Object.entries(templates).map(([name, query]) => ({ name, query })), ...saved]
  function update(changes: Partial<Query>) {
    controller.current?.abort()
    setBusy(false)
    setError('')
    setResult(undefined)
    const next = { ...query, ...changes }
    if (!next.drug && next.lab) next.lab = { ...next.lab, timing: 'any' }
    setQuery(next)
  }
  function load(q: Query) {
    update(q)
    select(parts.find((p) => q[p] !== null) ?? 'join')
    setLayout((v) => v + 1)
  }
  function store(items: Saved[]) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(items))
      setSaved(items)
      setMessage('')
      return true
    } catch {
      setMessage('Browser storage unavailable.')
      return false
    }
  }
  function toggle(part: Part) {
    if (query[part] !== null) {
      update({ [part]: null })
      select(parts.find((p) => p !== part && query[p] !== null) ?? 'join')
    } else {
      update({ [part]: standard[part] })
      select(part)
    }
  }
  async function run() {
    if (invalid || busy) return
    controller.current?.abort()
    const request = new AbortController()
    controller.current = request
    const timeout = setTimeout(() => {
      request.abort()
      setError('This query took too long. Please try again.')
      setBusy(false)
    }, 20000)
    setBusy(true)
    setError('')
    setResult(undefined)
    try {
      const response = await fetch('/api/query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(query),
        signal: request.signal,
      })
      const data = await response.json()
      if (request.signal.aborted) return
      if (!response.ok) {
        setError(
          response.status === 429
            ? 'Too many queries. Try again in a minute.'
            : response.status === 400
              ? 'Check your filter values.'
              : 'The research database is unavailable. Your filters are still here.',
        )
        return
      }
      setResult(data)
    } catch {
      if (!request.signal.aborted) setError('Could not reach the query service. Check your connection.')
    } finally {
      clearTimeout(timeout)
      if (!request.signal.aborted) setBusy(false)
    }
  }
  const { lab } = query
  const current = invalid
    ? -1
    : options.findIndex((o) => JSON.stringify(o.query) === JSON.stringify(query))
  const templateCount = Object.keys(templates).length
  return (
    <main className="wrap product workspace">
      <div className="title-row">
        <h1>Research workspace</h1>
        <div className="toolbar">
          <select
            aria-label="Query templates"
            disabled={!ready}
            value={current}
            onChange={(e) => load(options[+e.target.value].query)}
          >
            <option value={-1} disabled>
              Custom query
            </option>
            <optgroup label="Templates">
              {options.slice(0, templateCount).map((t, i) => (
                <option key={i} value={i}>
                  {t.name}
                </option>
              ))}
            </optgroup>
            {!!saved.length && (
              <optgroup label="Saved on this device">
                {saved.map((t, i) => (
                  <option key={i} value={i + templateCount}>
                    {t.name}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
          <Dialog.Root
            open={dialog}
            onOpenChange={(v) => {
              setMessage('')
              setDialog(v)
            }}
          >
            <Dialog.Trigger className="btn" disabled={!ready || invalid}>
              <Bookmark size={16} />
              Save
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className="backdrop" />
              <Dialog.Content className="modal panel">
                <Dialog.Title asChild>
                  <h3>Save query</h3>
                </Dialog.Title>
                <Dialog.Description>Saved queries stay in this browser.</Dialog.Description>
                <Dialog.Close className="close" aria-label="Close">
                  <X size={18} />
                </Dialog.Close>
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    if (!name.trim() || options.some((o) => o.name === name.trim()))
                      return setMessage('Use a new query name.')
                    if (store([...saved, { name: name.trim(), query }])) {
                      setName('')
                      setDialog(false)
                    }
                  }}
                >
                  <input
                    placeholder="Query name"
                    value={name}
                    maxLength={44}
                    required
                    onChange={(e) => setName(e.target.value)}
                    aria-label="Query name"
                  />
                  <button className="btn primary">Save</button>
                </form>
                {message && <p role="alert">{message}</p>}
                {saved.map((s, i) => (
                  <div key={s.name} className="saved">
                    <button
                      onClick={() => {
                        load(s.query)
                        setDialog(false)
                      }}
                    >
                      {s.name}
                    </button>
                    <button
                      aria-label={'Delete ' + s.name}
                      onClick={() => store(saved.filter((_, n) => n !== i))}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))}
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
          <button
            className="btn"
            title="Reset query"
            aria-label="Reset query"
            onClick={() => load(initial)}
          >
            <RotateCcw size={16} />
          </button>
          <button className="btn primary run-top" onClick={run} disabled={!ready || busy || invalid}>
            <Play size={15} />
            {busy ? 'Running…' : 'Run query'}
          </button>
        </div>
      </div>
      <div className="workspace-context">
        <span>{sample ? 'Generated demo dataset' : 'Synthetic clinical dataset'}</span>
        <QueryChecks />
      </div>
      <section className="editor" inert={!ready} aria-busy={!ready}>
        <div className="node-tools" role="group" aria-label="Toggle conditions">
          {parts.map((p) => (
            <button
              key={p}
              title={(query[p] === null ? 'Add ' : 'Remove ') + labels[p]}
              aria-pressed={query[p] !== null}
              onClick={() => toggle(p)}
            >
              {query[p] !== null ? <Check size={15} /> : <Plus size={15} />}
              {labels[p]}
            </button>
          ))}
          <button onClick={() => setLayout((v) => v + 1)} title="Auto layout" aria-label="Auto layout">
            <Network size={16} />
          </button>
        </div>
        <Canvas
          key={layout + ':' + parts.filter((p) => query[p] !== null).join('-')}
          query={query}
          active={active}
          select={select}
        />
        <aside aria-label="Condition settings">
          <div className="overline">Configure</div>
          <select
            value={active}
            aria-label="Select condition"
            disabled={!ready}
            onChange={(e) => select(e.target.value as typeof active)}
          >
            {parts
              .filter((p) => query[p] !== null)
              .map((p) => (
                <option key={p} value={p}>
                  {labels[p]}
                </option>
              ))}
            <option value="join">Match logic</option>
          </select>
          {active === 'diagnosis' && query.diagnosis && (
            <>
              <label>
                Condition
                <select
                  value={query.diagnosis}
                  onChange={(e) => update({ diagnosis: e.target.value as Query['diagnosis'] })}
                >
                  {Object.entries(diagnoses).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
              <p>SNOMED {query.diagnosis} · Any date</p>
            </>
          )}
          {active === 'drug' && query.drug && (
            <>
              <label>
                Generic drug
                <select
                  value={query.drug}
                  onChange={(e) => update({ drug: e.target.value as Query['drug'] })}
                >
                  {drugs.map((d) => (
                    <option key={d} value={d}>
                      {d[0].toUpperCase() + d.slice(1)}
                    </option>
                  ))}
                </select>
              </label>
              <p>The earliest start date anchors age and lab timing.</p>
            </>
          )}
          {active === 'age' && query.age !== null && (
            <>
              <label>
                Minimum age
                <input
                  type="number"
                  min={0}
                  max={120}
                  value={Number.isNaN(query.age) ? '' : query.age}
                  aria-invalid={badAge}
                  onChange={(e) => update({ age: e.target.valueAsNumber })}
                />
              </label>
              <p>
                Age in completed years at{' '}
                {query.drug
                  ? 'the first ' + query.drug + ' prescription'
                  : 'the latest date in this dataset'}
                .
              </p>
            </>
          )}
          {active === 'lab' && lab && (
            <>
              <label>
                Laboratory test
                <select
                  value={lab.code}
                  onChange={(e) => {
                    const code = e.target.value as typeof lab.code
                    update({ lab: { ...lab, code, value: labs[code].threshold } })
                  }}
                >
                  {Object.entries(labs).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.name}
                    </option>
                  ))}
                </select>
              </label>
              <label htmlFor="threshold">Value ({labs[lab.code].unit})</label>
              <div className="value">
                <select
                  aria-label="Comparison operator"
                  value={lab.op}
                  onChange={(e) => update({ lab: { ...lab, op: e.target.value as typeof lab.op } })}
                >
                  {operators.map((o) => (
                    <option key={o}>{o}</option>
                  ))}
                </select>
                <input
                  aria-label="Lab threshold"
                  type="number"
                  step="any"
                  id="threshold"
                  value={Number.isNaN(lab.value) ? '' : lab.value}
                  aria-invalid={badLab}
                  onChange={(e) => update({ lab: { ...lab, value: e.target.valueAsNumber } })}
                />
              </div>
              <label>
                Timing
                <select
                  value={lab.timing}
                  disabled={!query.drug}
                  onChange={(e) =>
                    update({ lab: { ...lab, timing: e.target.value as typeof lab.timing } })
                  }
                >
                  <option value="any">Any date</option>
                  <option value="after">After first dose</option>
                  <option value="before">Before first dose</option>
                </select>
              </label>
              <p>
                {query.drug
                  ? 'Before and after exclude the same day.'
                  : 'Add medication to compare dates.'}
              </p>
            </>
          )}
          <label>Match patients with</label>
          <div className="switch">
            {(['and', 'or'] as const).map((j) => (
              <button key={j} aria-pressed={j === query.join} onClick={() => update({ join: j })}>
                {j === 'and' ? 'All (AND)' : 'Any (OR)'}
              </button>
            ))}
          </div>
          <p>Select a node to edit its value. Use the toolbar to add or remove conditions.</p>
        </aside>
        <div className="query-row">
          <div>
            <div className="overline">Query summary</div>
            {invalid ? (
              <p role="alert">
                {badAge
                  ? 'Enter a whole age from 0 to 120.'
                  : 'Enter a lab value from −10,000 to 100,000.'}
              </p>
            ) : (
              <p>{describe(query)}</p>
            )}
          </div>
          <button className="btn primary run-bottom" onClick={run} disabled={!ready || busy || invalid}>
            <Play size={15} />
            {busy ? 'Running…' : 'Run query'}
          </button>
        </div>
      </section>
      <div ref={output} aria-live="polite">
        {busy && <Loading label="Counting matching patients" />}
        {error && (
          <div className="panel notice" role="alert">
            {error}
            <button className="btn" onClick={run}>
              Try again
            </button>
          </div>
        )}
        {result && <Results result={result} query={query} />}
      </div>
    </main>
  )
}
