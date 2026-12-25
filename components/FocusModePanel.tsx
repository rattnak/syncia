'use client'

import { useState } from 'react'
import { Card, CardHeader } from '@/components/ui/card'
import { useToast } from '@/components/ui/toast'
import { api } from '@/lib/fetcher'
import { cn } from '@/lib/utils'

export default function FocusModePanel({ projects, initialFocusedIds }: { projects: Array<{ id: string; name: string }>; initialFocusedIds: string[] }) {
  const toast = useToast()
  const [focused, setFocused] = useState(initialFocusedIds)
  const [saving, setSaving] = useState(false)

  async function toggle(id: string) {
    const previous = focused
    const next = focused.includes(id) ? focused.filter((f) => f !== id) : [...focused, id]
    setFocused(next)
    setSaving(true)
    try {
      await api('POST', '/api/availability', { focusedProjectIds: next })
    } catch (err) {
      setFocused(previous)
      toast.error(err)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card>
      <CardHeader title="Focus" description="Show your teammates what you are working on now." />
      <ul className="px-2 pb-2 sm:px-3">
        {projects.map((p) => {
          const on = focused.includes(p.id)
          return (
            <li key={p.id}>
              <button type="button" role="switch" aria-checked={on} onClick={() => { if (!saving) toggle(p.id) }} className="flex w-full items-center gap-3 rounded-lg px-2 py-2.5 text-left text-sm text-gray-900 transition-colors hover:bg-gray-50">
                <span className="min-w-0 flex-1 truncate">{p.name}</span>
                <span aria-hidden className={cn('flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors', on ? 'bg-green-600' : 'bg-gray-300')}>
                  <span className={cn('h-4 w-4 rounded-full bg-white shadow-sm transition-transform', on && 'translate-x-4')} />
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}
