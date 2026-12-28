import Link from 'next/link'
import Image from 'next/image'
import { ArrowRight, ChevronRight, Info } from 'lucide-react'
import { latest } from '@helix/database'
import type { Summary } from '@helix/shared'
import { DatasetStats, TemplateLinks } from '../components/overview'
import { Brand } from '../components/header'
import { LocalSetupLink } from '../components/local-setup'
import helix from '../public/helix.png'

export const dynamic = 'force-dynamic'
export default async function Home() {
  const run = await latest().catch(() => null)
  const summary = run?.summary as Summary | undefined
  return (
    <main className="home">
      {summary?.sample && (
        <aside className="demo-notice" aria-label="About the demo dataset">
          <div className="wrap">
            <Info size={16} aria-hidden />
            <p>
              <strong>This demo uses generated data.</strong> To test the original Coherent dataset from
              the hackathon, run Helix locally.
            </p>
            <LocalSetupLink />
          </div>
        </aside>
      )}
      <div className="wrap">
        <section className="hero">
          <div className="art" aria-hidden>
            <Image src={helix} alt="" preload sizes="(max-width: 760px) 100vw, 58vw" quality={75} />
          </div>
          <div className="hero-copy">
            <Link href="/quality" className="eyebrow">
              <span className="status" />
              {summary?.sample ? 'Generated demo dataset' : 'Synthetic clinical dataset'}{' '}
              <ChevronRight size={14} />
            </Link>
            <h1>
              Clinical data,
              <br />
              <span>
                made <em>clear.</em>
              </span>
            </h1>
            <p>
              Build patient cohorts and explore clinical patterns
              <br className="desktop-break" /> without exposing individual records.
            </p>
            <Link className="btn primary" href="/workspace">
              Open workspace <ArrowRight size={18} />
            </Link>
          </div>
        </section>
        <DatasetStats summary={summary} />
        <TemplateLinks />
        <footer className="flex justify-between items-center">
          <Brand />
          <Link href="/docs">Documentation</Link>
        </footer>
      </div>
    </main>
  )
}
