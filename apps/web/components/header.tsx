'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState, useRef, useEffect } from 'react'
import { BookOpen, Menu, X } from 'lucide-react'

const pages = [
  ['/', 'Overview'],
  ['/workspace', 'Workspace'],
  ['/quality', 'Data quality'],
]
export function Brand() {
  return (
    <Link className="brand" href="/" aria-label="Helix home">
      <svg width="34" height="34" viewBox="0 0 36 36" fill="none" aria-hidden="true">
        <g transform="rotate(36 18 18)" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round">
          <path d="M9 2c0 16 18 16 18 32M27 2c0 16-18 16-18 32" />
          <path d="M10 5h16m-14 5h12M12 26h12m-14 5h16" strokeWidth="2.3" />
        </g>
      </svg>
      Helix
    </Link>
  )
}
export function Header() {
  const path = usePathname()
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    function outside(e: Event) {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
    }
  }, [open])
  return (
    <header
      ref={root}
      className="topbar"
      onKeyDown={(e) => {
        if (open && e.key === 'Escape') {
          setOpen(false)
          toggle.current?.focus()
        }
      }}
    >
      <div
        className="navwrap"
        onClick={(e) => {
          if ((e.target as Element).closest('a')) setOpen(false)
        }}
      >
        <Brand />
        <nav id="primary-nav" className={open ? 'expanded' : ''} aria-label="Main navigation">
          {pages.map(([href, label]) => (
            <Link key={href} href={href} aria-current={path === href ? 'page' : undefined}>
              {label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-3">
          <Link href="/docs" aria-current={path === '/docs' ? 'page' : undefined} className="docs-link">
            <BookOpen size={16} /> Docs
          </Link>
          <button
            className="menu"
            ref={toggle}
            aria-controls="primary-nav"
            aria-label="Toggle navigation"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            {open ? <X /> : <Menu />}
          </button>
        </div>
      </div>
    </header>
  )
}
