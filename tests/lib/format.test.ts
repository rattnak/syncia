import { describe, expect, it } from 'vitest'
import { addDays, campusHour, campusToday, dueInfo, formatDay, relativeTime } from '@/lib/format'

describe('campus dates', () => {
  it('uses the campus day, not the server day', () => {
    // 03:00 UTC on 2 January is still the evening of 1 January in Kansas.
    const evening = new Date('2026-01-02T03:00:00Z')
    expect(campusToday(evening)).toBe('2026-01-01')
    expect(campusHour(evening)).toBe(21)
    expect(campusHour(new Date('2026-01-02T06:30:00Z'))).toBe(0)
  })

  it('adds days across months and clock changes', () => {
    expect(addDays('2026-02-27', 2)).toBe('2026-03-01')
    expect(addDays('2026-03-07', 7)).toBe('2026-03-14')
  })

  it('does not shift a date-only value', () => expect(formatDay('2026-01-04')).toBe('Jan 4'))
})

describe('dueInfo', () => {
  it.each([
    ['2026-03-06', '2d overdue', 'overdue'],
    ['2026-03-08', 'Today', 'soon'],
    ['2026-03-09', 'Tomorrow', 'soon'],
    ['2026-03-11', 'Mar 11', 'soon'],
    ['2026-03-12', 'Mar 12', 'later'],
  ])('%s is "%s"', (date, label, tone) => expect(dueInfo(date, '2026-03-08')).toEqual({ label, tone }))
})

it('shortens past times', () => {
  const now = Date.parse('2026-03-08T12:00:00Z')
  const ago = (minutes: number) => relativeTime(new Date(now - minutes * 60_000).toISOString(), now)
  expect([ago(0), ago(59), ago(60), ago(60 * 24), ago(60 * 24 * 7)]).toEqual(['just now', '59m ago', '1h ago', '1d ago', 'Mar 1'])
})
