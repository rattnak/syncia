// Links that open Teams or the user's mail app with the details filled in.
// They need no Microsoft permissions, because the user completes the action.

const TEAMS_HOSTS = ['teams.microsoft.com', 'teams.cloud.microsoft']

/** Only real Teams addresses may be saved or shown as a project's channel. */
export function isTeamsUrl(value: string | null | undefined): value is string {
  if (!value) return false
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && TEAMS_HOSTS.includes(url.hostname) && !url.username && !url.port
  } catch {
    return false
  }
}

// encodeURIComponent, not URLSearchParams: mail apps show "+" instead of a space.
const query = (params: Record<string, string>) =>
  Object.entries(params).map(([key, value]) => `${key}=${encodeURIComponent(value)}`).join('&')

/** Opens the new-meeting form, with everyone's availability in its Scheduling Assistant. */
export function newMeetingUrl(subject: string, attendees: string[]): string {
  return `https://teams.microsoft.com/l/meeting/new?${query({ subject, attendees: attendees.join(',') })}`
}

export function inviteEmailUrl(to: string, projectName: string, inviteUrl: string): string {
  return `mailto:${encodeURIComponent(to)}?${query({
    subject: `Join ${projectName} on Syncia`,
    body: `Hi,\n\nPlease join "${projectName}" on Syncia:\n${inviteUrl}\n\nSign in with your FHSU account. The link works for 7 days.`,
  })}`
}
