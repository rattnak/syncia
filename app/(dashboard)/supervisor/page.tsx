import { Lock, Users } from 'lucide-react'
import { redirect } from 'next/navigation'
import AskAI from '@/components/AskAI'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Card, CardHeader } from '@/components/ui/card'
import { Message } from '@/components/ui/message'
import { TimeAgo } from '@/components/ui/time-ago'
import { LOG_STATUS } from '@/lib/status'
import { createClient } from '@/lib/supabase/server'

export default async function SupervisorPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (profile?.role !== 'supervisor' && profile?.role !== 'admin') {
    return (
      <Message icon={<Lock className="h-5 w-5" />} title="This page is for supervisors">
        If you supervise a team, ask an admin to change your role.
      </Message>
    )
  }

  const { data: shared } = await supabase
    .from('project_members')
    .select('user_id, project_id')
    .eq('supervisor_id', user.id)
    .eq('share_with_supervisor', true)
    .eq('status', 'active')
  if (!shared?.length) {
    return (
      <Message icon={<Users className="h-5 w-5" />} title="No one is sharing with you yet">
        Team members choose this themselves, in the Team tab of their project.
      </Message>
    )
  }

  const userIds = Array.from(new Set(shared.map((m) => m.user_id)))
  const projectIds = Array.from(new Set(shared.map((m) => m.project_id)))
  const [people, projects, logRows] = await Promise.all([
    supabase.from('profiles').select('id, full_name, email').in('id', userIds),
    supabase.from('projects').select('id, name').in('id', projectIds),
    supabase.from('progress_logs').select('id, title, description, status, created_at, user_id, project_id').in('user_id', userIds).in('project_id', projectIds).order('created_at', { ascending: false }).limit(200),
  ])
  // Someone may share one project and not another, so check each pair.
  const pairs = new Set(shared.map((m) => `${m.user_id}:${m.project_id}`))
  const logs = (logRows.data ?? []).filter((l) => pairs.has(`${l.user_id}:${l.project_id}`))
  const projectName = (id: string) => projects.data?.find((p) => p.id === id)?.name ?? 'Project'
  const members = (people.data ?? []).map((p) => ({ id: p.id, name: p.full_name ?? p.email, email: p.email }))

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">Supervisor</h1>
      <p className="mb-6 mt-1 text-sm text-gray-600">Progress updates from people who chose to share them with you.</p>

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-5">
          {members.map((person) => {
            const theirs = logs.filter((l) => l.user_id === person.id)
            return (
              <Card key={person.id}>
                <div className="flex items-center gap-3 px-4 py-4 sm:px-5">
                  <Avatar name={person.name} className="h-9 w-9 text-xs" />
                  <div className="min-w-0">
                    <h2 className="truncate text-[15px] font-semibold text-gray-900">{person.name}</h2>
                    <p className="truncate text-xs text-gray-600">{shared.filter((m) => m.user_id === person.id).map((m) => projectName(m.project_id)).join(', ')}</p>
                  </div>
                </div>
                <ul className="divide-y divide-gray-100 border-t border-gray-100">
                  {theirs.length === 0 && <li className="px-4 py-4 text-sm text-gray-600 sm:px-5">No updates yet.</li>}
                  {theirs.map((log) => (
                    <li key={log.id} className="px-4 py-3.5 sm:px-5">
                      <div className="flex items-start justify-between gap-3">
                        <p className="text-sm font-medium text-gray-900">{log.title}</p>
                        <Badge tone={LOG_STATUS[log.status].tone}>{LOG_STATUS[log.status].label}</Badge>
                      </div>
                      {log.description && <p className="mt-0.5 text-sm text-gray-700">{log.description}</p>}
                      <p className="mt-1 text-xs text-gray-600">{projectName(log.project_id)} · <TimeAgo iso={log.created_at} /></p>
                    </li>
                  ))}
                </ul>
              </Card>
            )
          })}
        </div>
        <Card>
          <CardHeader title="Ask AI" description="Answers use only the updates shared with you." />
          <div className="px-4 pb-5 sm:px-5"><AskAI members={members} /></div>
        </Card>
      </div>
    </div>
  )
}
