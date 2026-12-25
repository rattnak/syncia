import { relativeTime } from '@/lib/format'

/** "5m ago". The server and browser may differ by a minute, which is fine here. */
export function TimeAgo({ iso }: { iso: string }) {
  return <time dateTime={iso} suppressHydrationWarning>{relativeTime(iso)}</time>
}
