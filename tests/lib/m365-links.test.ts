import { describe, expect, it } from 'vitest'
import { inviteEmailUrl, isTeamsUrl, newMeetingUrl } from '@/lib/m365-links'

describe('isTeamsUrl', () => {
  it.each(['https://teams.microsoft.com/l/channel/19%3Aabc/General', 'https://teams.cloud.microsoft/l/channel/1'])('accepts %s', (url) => expect(isTeamsUrl(url)).toBe(true))

  it.each([
    'http://teams.microsoft.com/l/channel/1',
    'https://teams.microsoft.com.example.com/',
    'https://example.com/?https://teams.microsoft.com/',
    'https://teams.microsoft.com@example.com/',
    'https://user@teams.microsoft.com/',
    'https://teams.microsoft.com:8443/',
    'javascript:alert(1)//teams.microsoft.com',
    'teams.microsoft.com',
    '',
    null,
  ])('rejects %s', (url) => expect(isTeamsUrl(url)).toBe(false))
})

it('keeps special characters in a meeting link', () => {
  const url = new URL(newMeetingUrl('R&D + plans #1', ['a@fhsu.edu', 'b@fhsu.edu']))
  expect(url.searchParams.get('subject')).toBe('R&D + plans #1')
  expect(url.searchParams.get('attendees')).toBe('a@fhsu.edu,b@fhsu.edu')
})

it('writes spaces as %20 in an invite email', () => {
  const url = inviteEmailUrl('a@fhsu.edu', 'R&D', 'https://syncia.test/invites/t')
  expect(url).toMatch(/^mailto:a%40fhsu\.edu\?subject=Join%20R%26D%20on%20Syncia&body=/)
  expect(url).not.toContain('+')
  expect(decodeURIComponent(url)).toContain('https://syncia.test/invites/t')
})
