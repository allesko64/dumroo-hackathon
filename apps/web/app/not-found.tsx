import Link from 'next/link'
export default function MissingPage() {
  return (
    <main className="wrap product">
      <h1>Page not found</h1>
      <p className="intro">This address does not match a Helix page.</p>
      <Link className="btn primary w-fit" href="/">
        Back to overview
      </Link>
    </main>
  )
}
