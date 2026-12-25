'use client'

import { useEffect, useState } from 'react'
import { buttonClass } from '@/components/ui/button'
import { Card, CardHeader, Skeleton } from '@/components/ui/card'
import { api, errorMessage } from '@/lib/fetcher'
import { addDays } from '@/lib/format'

interface CalendarEvent {
  id: string
  subject: string
  start: string
  end: string
  joinUrl: string | null
  projectName?: string | null
}

// Meetings are shown in the reader's own time zone, like Outlook does.
const localDay = (d: Date) => new Intl.DateTimeFormat('en-CA').format(d)
const time = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })

function dayLabel(day: string) {
  const today = localDay(new Date())
  if (day === today) return 'Today'
  if (day === addDays(today, 1)) return 'Tomorrow'
  return new Date(`${day}T00:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'UTC' })
}

export default function CalendarBriefing() {
  const [events, setEvents] = useState<CalendarEvent[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let current = true
    api<{ events: CalendarEvent[] }>('GET', '/api/calendar/events')
      .then((d) => { if (current) setEvents(d.events) })
      .catch((err) => { if (current) setError(errorMessage(err)) })
    return () => { current = false }
  }, [])

  const days = Array.from(new Set((events ?? []).map((e) => localDay(new Date(e.start)))))

  return (
    <Card>
      <CardHeader title="Upcoming meetings" description="From your Outlook calendar, next 7 days." />
      <div className="space-y-4 px-4 pb-4 sm:px-5">
        {error && <p className="text-sm text-gray-700">{error}</p>}
        {!events && !error && <div className="space-y-2"><Skeleton className="h-10" /><Skeleton className="h-10" /></div>}
        {events?.length === 0 && <p className="text-sm text-gray-600">No meetings in the next 7 days.</p>}
        {days.map((day) => (
          <div key={day} className="fade-in">
            <h3 className="mb-1.5 text-xs font-medium text-gray-600">{dayLabel(day)}</h3>
            <ul className="space-y-3">
              {events!.filter((e) => localDay(new Date(e.start)) === day).map((e) => (
                <li key={e.id} className="flex items-start gap-3 border-l-2 border-blue-500 pl-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-gray-900">{e.subject}</p>
                    <p className="text-xs text-gray-600">{time(e.start)} to {time(e.end)}{e.projectName && <> · {e.projectName}</>}</p>
                  </div>
                  {e.joinUrl && <a href={e.joinUrl} target="_blank" rel="noreferrer" className={buttonClass('secondary', 'sm')}>Join</a>}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </Card>
  )
}
