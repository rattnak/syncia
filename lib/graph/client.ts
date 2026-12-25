// Microsoft Graph, using the signed-in user's own token (delegated permissions).
// Syncia only reads the user's calendar, which needs Calendars.Read. Meetings
// and chat happen in Teams itself: see lib/m365-links.ts.

const GRAPH_BASE = 'https://graph.microsoft.com/v1.0'

async function graphGet(path: string, accessToken: string, extraHeaders: Record<string, string> = {}) {
  const res = await fetch(`${GRAPH_BASE}${path}`, {
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json', ...extraHeaders },
  })
  if (!res.ok) throw new Error(`Graph GET ${path} failed: ${res.status}`)
  return res.json()
}

/** The signed-in user's calendar events, starting from the beginning of today (UTC). */
export async function getUserCalendarEvents(
  accessToken: string,
  daysAhead = 7
): Promise<Array<{
  id: string
  subject: string
  start: string
  end: string
  attendeeEmails: string[]
  joinUrl: string | null
}>> {
  // Start from beginning of today (UTC) so we don't miss morning events
  const startOfToday = new Date()
  startOfToday.setUTCHours(0, 0, 0, 0)
  const startDateTime = startOfToday.toISOString()
  const endDateTime = new Date(startOfToday.getTime() + daysAhead * 24 * 60 * 60 * 1000).toISOString()

  // calendarView returns events in the user's mailbox timezone — request UTC via Prefer header
  const data = await graphGet(
    `/me/calendarView?startDateTime=${startDateTime}&endDateTime=${endDateTime}&$select=id,subject,start,end,attendees,onlineMeeting&$orderby=start/dateTime&$top=50`,
    accessToken,
    { 'Prefer': 'outlook.timezone="UTC"' }
  )

  return (data.value ?? []).map((e: {
    id: string
    subject?: string
    start?: { dateTime?: string; timeZone?: string }
    end?: { dateTime?: string; timeZone?: string }
    attendees?: Array<{ emailAddress?: { address?: string } }>
    onlineMeeting?: { joinUrl?: string } | null
  }) => {
    // Graph returns dateTime without Z when using Prefer UTC — add it explicitly
    const startRaw = e.start?.dateTime ?? ''
    const endRaw = e.end?.dateTime ?? ''
    const toISO = (dt: string) => dt.endsWith('Z') ? dt : dt + 'Z'
    return {
      id: e.id,
      subject: e.subject ?? '(No subject)',
      start: toISO(startRaw),
      end: toISO(endRaw),
      attendeeEmails: (e.attendees ?? []).map((a) => a.emailAddress?.address ?? '').filter(Boolean),
      joinUrl: e.onlineMeeting?.joinUrl ?? null,
    }
  })
}
