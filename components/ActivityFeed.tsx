'use client'

import { useEffect, useState } from 'react'
import { Card, CardHeader, Skeleton } from '@/components/ui/card'
import { TimeAgo } from '@/components/ui/time-ago'
import { api } from '@/lib/fetcher'

interface ActivityItem {
  id: string
  actor: { full_name: string | null; email: string } | null
  entity_type: string
  action: string
  meta: { title?: string; taskTitle?: string }
  created_at: string
}

function describe({ entity_type, action, meta }: ActivityItem) {
  const title = meta.title ?? meta.taskTitle
  if (action === 'commented') return `commented on "${title}"`
  return `${action} ${entity_type.replace('_', ' ')}${title ? ` "${title}"` : ''}`
}

export default function ActivityFeed({ projectId }: { projectId: string }) {
  const [items, setItems] = useState<ActivityItem[] | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let current = true
    api<{ activity: ActivityItem[] }>('GET', `/api/projects/${projectId}/activity`)
      .then((d) => { if (current) setItems(d.activity) })
      .catch(() => { if (current) setFailed(true) })
    return () => { current = false }
  }, [projectId])

  return (
    <Card>
      <CardHeader title="Recent activity" />
      <div className="px-4 pb-4 sm:px-5">
        {failed && <p className="text-sm text-gray-600">Activity could not be loaded.</p>}
        {!items && !failed && <div className="space-y-3"><Skeleton className="h-8" /><Skeleton className="h-8" /><Skeleton className="h-8" /></div>}
        {items?.length === 0 && <p className="text-sm text-gray-600">New tasks and comments will show up here.</p>}
        <ul className="space-y-3">
          {items?.map((item) => (
            <li key={item.id} className="text-[13px] leading-snug text-gray-700">
              <span className="font-medium text-gray-900">{item.actor?.full_name ?? item.actor?.email ?? 'Someone'}</span> {describe(item)}
              <span className="block text-xs text-gray-500"><TimeAgo iso={item.created_at} /></span>
            </li>
          ))}
        </ul>
      </div>
    </Card>
  )
}
