'use client'

import { Heart, Sparkles } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/card'
import { Field, Select, Textarea } from '@/components/ui/field'
import { api, errorMessage } from '@/lib/fetcher'
import type { Person } from '@/components/project/types'

/** Fired after a question, so the hearts in the header stay correct. */
export const HEARTS_CHANGED = 'syncia:hearts-changed'

const SUGGESTIONS = [
  { label: 'Summarize status', query: 'Give me a short status summary: what is done, what is in progress, what is blocked and what is coming up.' },
  { label: 'What is at risk?', query: 'Which work is overdue or at risk, and why?' },
  { label: 'What should happen next?', query: 'What are the most important next steps, and who should take them?' },
]

export default function AskAI({ projectId, members }: { projectId?: string; members: Person[] }) {
  const [query, setQuery] = useState('')
  const [about, setAbout] = useState('')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<{ question: string; answer?: string; error?: string } | null>(null)

  async function ask(question: string) {
    setLoading(true)
    setResult({ question })
    try {
      const { answer } = await api<{ answer: string }>('POST', '/api/ai/query', { query: question, projectId, subjectUserId: about || undefined })
      setResult({ question, answer })
      setQuery('')
    } catch (err) {
      setResult({ question, error: errorMessage(err) })
    } finally {
      setLoading(false)
      window.dispatchEvent(new Event(HEARTS_CHANGED))
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    if (query.trim()) ask(query.trim())
  }

  return (
    <div className="space-y-5">
      <form onSubmit={submit} className="space-y-3">
        <Field label="Your question">
          <Textarea
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (!loading) submit(e) } }}
            placeholder="What has the team worked on this week?"
          />
        </Field>
        <Field label="Progress updates from">
          <Select value={about} onChange={(e) => setAbout(e.target.value)}>
            <option value="">Everyone</option>
            {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </Select>
        </Field>
        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-1 text-xs text-gray-600"><Heart className="h-3.5 w-3.5 fill-rose-500 text-rose-500" aria-hidden />Uses 1 heart</span>
          <Button type="submit" loading={loading} disabled={!query.trim()}>{!loading && <Sparkles className="h-4 w-4" aria-hidden />}Ask</Button>
        </div>
      </form>

      {!result && (
        <div className="flex flex-wrap gap-2">
          {SUGGESTIONS.map((s) => <Button key={s.label} variant="secondary" size="sm" onClick={() => ask(s.query)}>{s.label}</Button>)}
        </div>
      )}

      {result && (
        <div aria-live="polite" className="border-t border-gray-100 pt-4">
          <p className="text-sm font-medium text-gray-900">{result.question}</p>
          {loading && <div className="mt-3 space-y-2"><Skeleton className="h-3.5 w-full" /><Skeleton className="h-3.5 w-11/12" /><Skeleton className="h-3.5 w-3/5" /></div>}
          {result.answer && (
            <>
              <p className="fade-in mt-2 whitespace-pre-wrap text-sm leading-relaxed text-gray-800">{result.answer}</p>
              <p className="mt-3 text-xs text-gray-500">Written by AI from your project data. Check important details.</p>
            </>
          )}
          {result.error && <p role="alert" className="mt-2 text-sm text-red-700">{result.error}</p>}
        </div>
      )}
    </div>
  )
}
