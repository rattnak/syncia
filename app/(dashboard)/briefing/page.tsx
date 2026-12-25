import { CircleCheck } from 'lucide-react'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import CalendarBriefing from '@/components/CalendarBriefing'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Card, CardHeader, EmptyState } from '@/components/ui/card'
import { addDays, campusToday, dueInfo } from '@/lib/format'
import { createClient } from '@/lib/supabase/server'

export default async function BriefingPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: memberships } = await supabase.from('project_members').select('project_id').eq('user_id', user.id).eq('status', 'active')
  const projectIds = (memberships ?? []).map((m) => m.project_id)
  const today = campusToday()
  const weekAhead = addDays(today, 7)

  const [projectRows, taskRows, milestoneRows, logRows] = await Promise.all([
    supabase.from('projects').select('id, name').in('id', projectIds).order('name'),
    supabase.from('tasks').select('id, title, due_date, priority, project_id, assignee_id').in('project_id', projectIds).lte('due_date', weekAhead).not('status', 'in', '(done,cancelled)').order('due_date', { ascending: true }),
    supabase.from('milestones').select('project_id').in('project_id', projectIds).not('status', 'in', '(completed,cancelled)'),
    supabase.from('progress_logs').select('id, title, project_id, user_id').in('project_id', projectIds).eq('status', 'in_progress').order('updated_at', { ascending: false }).limit(12),
  ])
  const projects = projectRows.data ?? []
  const dueTasks = taskRows.data ?? []
  const logs = logRows.data ?? []
  const { data: authors } = await supabase.from('profiles').select('id, full_name, email').in('id', logs.map((l) => l.user_id))

  const projectName = (id: string) => projects.find((p) => p.id === id)?.name ?? ''
  const mine = dueTasks.filter((t) => t.assignee_id === user.id).map((t) => ({ ...t, due: dueInfo(t.due_date!, today) }))
  const overdue = mine.filter((t) => t.due.tone === 'overdue').length

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">Briefing</h1>
      <p className="mb-6 mt-1 text-sm text-gray-600">
        {new Date(`${today}T00:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' })}
      </p>

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-5">
          <Card>
            <CardHeader title="Your tasks this week" action={overdue > 0 && <Badge tone="red">{overdue} overdue</Badge>} />
            {mine.length === 0 ? (
              <EmptyState icon={<CircleCheck className="h-5 w-5" />} title="Nothing due this week" />
            ) : (
              <ul className="divide-y divide-gray-100 border-t border-gray-100">
                {mine.map((t) => (
                  <li key={t.id}>
                    <Link href={`/projects/${t.project_id}?task=${t.id}`} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-gray-50 sm:px-5">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-gray-900">{t.title}</span>
                        <span className="block truncate text-xs text-gray-600">{projectName(t.project_id)}{t.priority === 'high' && ' · High priority'}</span>
                      </span>
                      <Badge tone={t.due.tone === 'overdue' ? 'red' : t.due.tone === 'soon' ? 'amber' : 'gray'}>{t.due.label}</Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <CardHeader title="What your teams are working on" />
            {logs.length === 0 ? (
              <p className="px-4 pb-5 text-sm text-gray-600 sm:px-5">No progress updates are marked in progress.</p>
            ) : (
              <ul className="divide-y divide-gray-100 border-t border-gray-100">
                {logs.map((log) => {
                  const author = authors?.find((a) => a.id === log.user_id)
                  const name = author?.full_name ?? author?.email ?? 'Someone'
                  return (
                    <li key={log.id}>
                      <Link href={`/projects/${log.project_id}?tab=updates`} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-gray-50 sm:px-5">
                        <Avatar name={name} />
                        <span className="min-w-0">
                          <span className="block truncate text-sm text-gray-900">{log.title}</span>
                          <span className="block truncate text-xs text-gray-600">{name} · {projectName(log.project_id)}</span>
                        </span>
                      </Link>
                    </li>
                  )
                })}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-5">
          <CalendarBriefing />
          {projects.length > 0 && (
            <Card>
              <CardHeader title="Projects this week" />
              <ul className="divide-y divide-gray-100 border-t border-gray-100">
                {projects.map((p) => {
                  const due = dueTasks.filter((t) => t.project_id === p.id)
                  const late = due.filter((t) => t.due_date! < today).length
                  const milestones = (milestoneRows.data ?? []).filter((m) => m.project_id === p.id).length
                  return (
                    <li key={p.id}>
                      <Link href={`/projects/${p.id}`} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-gray-50 sm:px-5">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium text-gray-900">{p.name}</span>
                          <span className="block text-xs text-gray-600">{due.length - late} due · {milestones} open {milestones === 1 ? 'milestone' : 'milestones'}</span>
                        </span>
                        {late > 0 ? <Badge tone="red">{late} overdue</Badge> : <Badge tone="green">On track</Badge>}
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}
