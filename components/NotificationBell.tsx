'use client'

import { Bell, CalendarClock, ClipboardList, Clock, Flag, Mail, type LucideIcon } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/card'
import { TimeAgo } from '@/components/ui/time-ago'
import { useToast } from '@/components/ui/toast'
import { api } from '@/lib/fetcher'
import { useDismiss } from '@/lib/use-dismiss'
import { cn } from '@/lib/utils'

type Payload = Partial<Record<'taskId' | 'taskTitle' | 'milestoneTitle' | 'projectId' | 'projectName' | 'token', string>>
interface Notification { id: string; type: string; payload: Payload; is_read: boolean; created_at: string }

const TYPES: Record<string, { icon: LucideIcon; text: (p: Payload) => string }> = {
  task_assigned: { icon: ClipboardList, text: (p) => `You were assigned "${p.taskTitle}"` },
  task_overdue: { icon: CalendarClock, text: (p) => `"${p.taskTitle}" is overdue` },
  milestone_due: { icon: Flag, text: (p) => `"${p.milestoneTitle}" is due soon` },
  project_stale: { icon: Clock, text: (p) => `No activity in ${p.projectName} for 5 days` },
  invite_received: { icon: Mail, text: (p) => `You were invited to ${p.projectName}` },
}

function linkFor({ type, payload }: Notification) {
  if (type === 'invite_received') return `/invites/${payload.token}`
  return `/projects/${payload.projectId}${payload.taskId ? `?task=${payload.taskId}` : ''}`
}

export default function NotificationBell() {
  const router = useRouter()
  const toast = useToast()
  const [items, setItems] = useState<Notification[]>([])
  const [open, setOpen] = useState(false)
  const ref = useDismiss<HTMLDivElement>(open, () => setOpen(false))
  const unread = items.filter((n) => !n.is_read).length

  const load = useCallback(() => {
    if (document.hidden) return
    // A missed refresh is not worth a message; the next one is a minute away.
    api<{ notifications: Notification[] }>('GET', '/api/notifications').then((d) => setItems(d.notifications)).catch(() => {})
  }, [])

  useEffect(() => {
    load()
    const timer = setInterval(load, 60_000)
    document.addEventListener('visibilitychange', load)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', load) }
  }, [load])

  function openItem(n: Notification) {
    setOpen(false)
    if (!n.is_read) {
      setItems((all) => all.map((i) => (i.id === n.id ? { ...i, is_read: true } : i)))
      api('PATCH', `/api/notifications/${n.id}`).catch(() => load())
    }
    router.push(linkFor(n))
  }

  async function readAll() {
    try {
      await api('POST', '/api/notifications/read-all')
      setItems((all) => all.map((n) => ({ ...n, is_read: true })))
    } catch (err) {
      toast.error(err)
    }
  }

  return (
    <div ref={ref} className="sm:relative">
      <button type="button" aria-expanded={open} aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'} onClick={() => setOpen((v) => !v)} className="relative flex h-9 w-9 items-center justify-center rounded-lg text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900">
        <Bell className="h-[18px] w-[18px]" aria-hidden />
        {unread > 0 && <span aria-hidden className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-semibold text-white">{unread > 9 ? '9+' : unread}</span>}
      </button>

      {open && (
        <div className="fade-in absolute inset-x-4 top-full z-50 mt-2 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-lg sm:left-auto sm:right-0 sm:w-80">
          <div className="flex h-12 items-center justify-between border-b border-gray-100 pl-4 pr-2">
            <span className="text-sm font-semibold text-gray-900">Notifications</span>
            {unread > 0 && <Button variant="ghost" size="sm" onClick={readAll}>Mark all read</Button>}
          </div>
          {items.length === 0 ? (
            <EmptyState title="You're all caught up" />
          ) : (
            <ul className="max-h-96 divide-y divide-gray-100 overflow-y-auto">
              {items.map((n) => {
                const Icon = TYPES[n.type]?.icon ?? Bell
                return (
                  <li key={n.id}>
                    <button type="button" onClick={() => openItem(n)} className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-gray-50">
                      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-gray-500" aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className={cn('block text-[13px] leading-snug', n.is_read ? 'text-gray-600' : 'font-medium text-gray-900')}>{TYPES[n.type]?.text(n.payload) ?? 'Something changed'}</span>
                        <span className="text-xs text-gray-500"><TimeAgo iso={n.created_at} /></span>
                      </span>
                      {!n.is_read && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-blue-600"><span className="sr-only">Unread</span></span>}
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
