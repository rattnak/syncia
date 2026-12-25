'use client'

import { CircleCheck, Flag, FolderKanban, Search } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useState, type KeyboardEvent } from 'react'
import { Input } from '@/components/ui/field'
import { api, errorMessage } from '@/lib/fetcher'
import { useDismiss } from '@/lib/use-dismiss'

interface Result { type: 'project' | 'milestone' | 'task'; id: string; title: string; subtitle?: string; href: string }

const ICONS = { project: FolderKanban, milestone: Flag, task: CircleCheck }

export default function SearchBar() {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Result[] | null>(null)
  const [error, setError] = useState('')
  const [open, setOpen] = useState(false)
  const ref = useDismiss<HTMLDivElement>(open, () => setOpen(false))
  const q = query.trim()

  useEffect(() => {
    if (q.length < 2) { setResults(null); setError(''); return }
    let current = true // an answer to an earlier query must not replace a newer one
    const timer = setTimeout(() => {
      api<{ results: Result[] }>('GET', `/api/search?q=${encodeURIComponent(q)}`)
        .then((d) => { if (current) { setResults(d.results); setError('') } })
        .catch((err) => { if (current) setError(errorMessage(err)) })
    }, 200)
    return () => { current = false; clearTimeout(timer) }
  }, [q])

  function moveFocus(e: KeyboardEvent) {
    const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
    if (!step) return
    e.preventDefault()
    const stops = Array.from(ref.current!.querySelectorAll<HTMLElement>('input, a'))
    stops[stops.indexOf(document.activeElement as HTMLElement) + step]?.focus()
  }

  return (
    <div ref={ref} className="relative" onKeyDown={moveFocus}>
      <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-gray-500" aria-hidden />
      <Input
        type="search"
        aria-label="Search projects and tasks"
        placeholder="Search"
        value={query}
        onFocus={() => setOpen(true)}
        onChange={(e) => { setQuery(e.target.value); setOpen(true) }}
        className="pl-8"
      />
      {open && q.length >= 2 && (results || error) && (
        <div className="fade-in absolute inset-x-0 top-full z-50 mt-2 overflow-hidden rounded-xl border border-gray-200 bg-white py-1 shadow-lg md:left-auto md:w-80">
          {error && <p role="alert" className="px-4 py-3 text-sm text-red-700">{error}</p>}
          {!error && results?.length === 0 && <p className="px-4 py-3 text-sm text-gray-600">Nothing matches &ldquo;{q}&rdquo;.</p>}
          {!error && results?.map((r) => {
            const Icon = ICONS[r.type]
            return (
              <Link key={`${r.type}-${r.id}`} href={r.href} onClick={() => { setOpen(false); setQuery('') }} className="flex items-start gap-3 px-4 py-2.5 transition-colors hover:bg-gray-50 focus-visible:bg-gray-50 focus-visible:-outline-offset-2">
                <Icon className="mt-0.5 h-4 w-4 shrink-0 text-gray-500" aria-hidden />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-gray-900">{r.title}</span>
                  {r.subtitle && <span className="block truncate text-xs text-gray-600">{r.subtitle}</span>}
                </span>
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}
