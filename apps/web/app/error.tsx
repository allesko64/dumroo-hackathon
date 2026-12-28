'use client'
import Link from 'next/link'
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="wrap product">
      <h1>Page unavailable</h1>
      <p className="intro" role="alert">
        Helix could not load this page. Check your connection and try again.
      </p>
      <div className="toolbar">
        <button className="btn primary" onClick={() => reset()}>
          Try again
        </button>
        <Link className="btn" href="/">
          Back to overview
        </Link>
      </div>
    </main>
  )
}
