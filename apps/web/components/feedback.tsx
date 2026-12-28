import { LoaderCircle } from 'lucide-react'

export function Loading({ label }: { label: string }) {
  return (
    <div role="status" className="loading">
      <LoaderCircle size={20} className="spin" aria-hidden />
      {label}…
    </div>
  )
}
export function scrollToResult(element: HTMLElement | null) {
  if (!element) return
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  element.scrollIntoView({
    behavior: reduced ? 'instant' : 'smooth',
    block: element.offsetHeight > window.innerHeight ? 'start' : 'nearest',
  })
}
