import { FolderPlus, Mail, Plus } from 'lucide-react'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import FocusModePanel from '@/components/FocusModePanel'
import SearchBar from '@/components/SearchBar'
import { Badge } from '@/components/ui/badge'
import { buttonClass } from '@/components/ui/button'
import { Card, EmptyState } from '@/components/ui/card'
import { campusHour, campusToday } from '@/lib/format'
import { createClient } from '@/lib/supabase/server'

export default async function DashboardPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const [memberships, invites, profile] = await Promise.all([
    supabase.from('project_members').select('project_id, role').eq('user_id', user.id).eq('status', 'active'),
    supabase.from('invites').select('id, token, project_id').eq('invited_email', user.email!).eq('status', 'pending').gt('expires_at', new Date().toISOString()),
    supabase.from('profiles').select('full_name').eq('id', user.id).single(),
  ])
  const projectIds = (memberships.data ?? []).map((m) => m.project_id)
  const inviteProjectIds = (invites.data ?? []).map((i) => i.project_id)

  const [projectRows, availability, members, openTasks] = await Promise.all([
    supabase.from('projects').select('id, name, description').in('id', [...projectIds, ...inviteProjectIds]).order('name'),
    supabase.from('availability').select('project_id, is_focused').eq('user_id', user.id).in('project_id', projectIds),
    supabase.from('project_members').select('project_id').in('project_id', projectIds).eq('status', 'active'),
    supabase.from('tasks').select('project_id, due_date').in('project_id', projectIds).not('status', 'in', '(done,cancelled)'),
  ])

  const today = campusToday()
  const projects = (projectRows.data ?? []).filter((p) => projectIds.includes(p.id)).map((p) => {
    const tasks = (openTasks.data ?? []).filter((t) => t.project_id === p.id)
    return {
      ...p,
      leader: memberships.data?.find((m) => m.project_id === p.id)?.role === 'leader',
      members: (members.data ?? []).filter((m) => m.project_id === p.id).length,
      open: tasks.length,
      overdue: tasks.filter((t) => t.due_date && t.due_date < today).length,
    }
  })

  const hour = campusHour()
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
  const firstName = profile.data?.full_name?.split(' ')[0]

  return (
    <div>
      <div className="mb-6 flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">{greeting}{firstName && `, ${firstName}`}</h1>
        <Link href="/projects/new" className={buttonClass('primary')}><Plus className="h-4 w-4" aria-hidden />New project</Link>
      </div>
      <div className="mb-5 md:hidden"><SearchBar /></div>

      {(invites.data ?? []).map((invite) => (
        <div key={invite.id} className="mb-5 flex items-center gap-3 rounded-xl border border-blue-200 bg-blue-50 py-3 pl-4 pr-3">
          <Mail className="h-4 w-4 shrink-0 text-blue-700" aria-hidden />
          <p className="min-w-0 flex-1 text-sm text-gray-900">
            You are invited to <span className="font-medium">{projectRows.data?.find((p) => p.id === invite.project_id)?.name ?? 'a project'}</span>
          </p>
          <Link href={`/invites/${invite.token}`} className={buttonClass('primary', 'sm')}>View</Link>
        </div>
      ))}

      {projects.length === 0 ? (
        <Card>
          <EmptyState icon={<FolderPlus className="h-5 w-5" />} title="No projects yet">
            <p>Create one and invite your team, or open the invite link you were sent.</p>
            <Link href="/projects/new" className={buttonClass('primary', 'md', 'mt-4')}>Create a project</Link>
          </EmptyState>
        </Card>
      ) : (
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="grid auto-rows-fr gap-4 sm:grid-cols-2">
            {projects.map((p) => (
              <Link key={p.id} href={`/projects/${p.id}`} className="flex flex-col rounded-xl border border-gray-200 bg-white p-5 transition hover:border-gray-300 hover:shadow-md">
                <span className="flex items-start justify-between gap-3">
                  <span className="text-[15px] font-semibold leading-snug text-gray-900">{p.name}</span>
                  {p.overdue > 0 && <Badge tone="red">{p.overdue} overdue</Badge>}
                </span>
                {p.description && <span className="mt-1.5 line-clamp-2 text-[13px] leading-relaxed text-gray-600">{p.description}</span>}
                <span className="mt-auto pt-4 text-xs text-gray-600">
                  {p.open} open {p.open === 1 ? 'task' : 'tasks'} · {p.members} {p.members === 1 ? 'member' : 'members'}{p.leader && ' · You lead this'}
                </span>
              </Link>
            ))}
          </div>
          <FocusModePanel projects={projects} initialFocusedIds={(availability.data ?? []).filter((a) => a.is_focused).map((a) => a.project_id)} />
        </div>
      )}
    </div>
  )
}
