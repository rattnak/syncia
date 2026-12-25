import { notFound, redirect } from 'next/navigation'
import type { People, Person } from '@/components/project/types'
import { createClient } from '@/lib/supabase/server'
import ProjectPageClient, { type Tab } from './ProjectPageClient'

interface PageProps {
  params: Promise<{ id: string }>
  searchParams: Promise<{ tab?: string; task?: string }>
}

const toPerson = (p: { id: string; full_name: string | null; email: string }): Person => ({ id: p.id, name: p.full_name ?? p.email, email: p.email })

export default async function ProjectPage({ params, searchParams }: PageProps) {
  const [{ id }, { tab, task }] = await Promise.all([params, searchParams])
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const [project, members, availability, logs, milestones, tasks, supervisors] = await Promise.all([
    supabase.from('projects').select('id, name, description, teams_channel_url').eq('id', id).single(),
    supabase.from('project_members').select('user_id, role, status, share_with_supervisor, supervisor_id').eq('project_id', id).in('status', ['active', 'pending']),
    supabase.from('availability').select('user_id, is_focused').eq('project_id', id),
    supabase.from('progress_logs').select('*').eq('project_id', id).order('created_at', { ascending: false }),
    supabase.from('milestones').select('*').eq('project_id', id).order('target_date', { ascending: true }),
    supabase.from('tasks').select('*').eq('project_id', id).order('due_date', { ascending: true }),
    supabase.from('profiles').select('id, full_name, email').eq('role', 'supervisor'),
  ])

  const mine = members.data?.find((m) => m.user_id === user.id && m.status === 'active')
  if (!project.data || !mine) notFound()

  const taskIds = (tasks.data ?? []).map((t) => t.id)
  const personIds = Array.from(new Set([
    ...(members.data ?? []).map((m) => m.user_id),
    ...(tasks.data ?? []).flatMap((t) => t.assignee_id ?? []),
    ...(logs.data ?? []).map((l) => l.user_id),
  ]))
  const [subtasks, profiles] = await Promise.all([
    taskIds.length ? supabase.from('subtasks').select('*').in('task_id', taskIds).order('created_at', { ascending: true }) : { data: [] },
    supabase.from('profiles').select('id, full_name, email').in('id', personIds),
  ])
  const people: People = Object.fromEntries((profiles.data ?? []).map((p) => [p.id, toPerson(p)]))

  return (
    <ProjectPageClient
      key={id}
      project={project.data}
      me={user.id}
      isLeader={mine.role === 'leader'}
      members={(members.data ?? []).map(({ user_id, role, status }) => ({ user_id, role, status }))}
      people={people}
      focused={(availability.data ?? []).filter((a) => a.is_focused).map((a) => a.user_id)}
      supervisors={(supervisors.data ?? []).map(toPerson)}
      sharedWith={mine.share_with_supervisor ? mine.supervisor_id : null}
      milestones={milestones.data ?? []}
      tasks={tasks.data ?? []}
      subtasks={subtasks.data ?? []}
      logs={logs.data ?? []}
      initialTab={tab === 'updates' || tab === 'team' ? (tab as Tab) : 'work'}
      initialTaskId={task && taskIds.includes(task) ? task : null}
    />
  )
}
