// The server runs in UTC, so "today" has to be worked out for the campus.
const CAMPUS_TIME_ZONE = 'America/Chicago'

/** Today on campus, as YYYY-MM-DD. */
export function campusToday(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: CAMPUS_TIME_ZONE }).format(now)
}

export function campusHour(now = new Date()): number {
  return Number(new Intl.DateTimeFormat('en-US', { timeZone: CAMPUS_TIME_ZONE, hour: 'numeric', hourCycle: 'h23' }).format(now))
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** "Jan 4" for a YYYY-MM-DD date, without shifting it between time zones. */
export function formatDay(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
}

export type DueTone = 'overdue' | 'soon' | 'later'

export function dueInfo(date: string, today = campusToday()): { label: string; tone: DueTone } {
  const days = Math.round((Date.parse(date) - Date.parse(today)) / 86_400_000)
  if (days < 0) return { label: `${-days}d overdue`, tone: 'overdue' }
  if (days === 0) return { label: 'Today', tone: 'soon' }
  if (days === 1) return { label: 'Tomorrow', tone: 'soon' }
  return { label: formatDay(date), tone: days <= 3 ? 'soon' : 'later' }
}

export function relativeTime(iso: string, now = Date.now()): string {
  const minutes = Math.floor((now - new Date(iso).getTime()) / 60_000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes}m ago`
  if (minutes < 60 * 24) return `${Math.floor(minutes / 60)}h ago`
  if (minutes < 60 * 24 * 7) return `${Math.floor(minutes / 60 / 24)}d ago`
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: CAMPUS_TIME_ZONE })
}
