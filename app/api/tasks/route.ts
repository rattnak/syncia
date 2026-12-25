import { NextResponse } from 'next/server'
import { ApiError, apiRoute, assertAssignable, requireMember, throwIfDbError } from '@/lib/api/auth'
import { createNotification } from '@/lib/notifications'
import { logActivity } from '@/lib/activity'

export const GET = apiRoute(async (req) => {
  const projectId = req.nextUrl.searchParams.get('projectId')
  const milestoneId = req.nextUrl.searchParams.get('milestoneId')
  const { supabase } = await requireMember(projectId)

  let query = supabase
    .from('tasks')
    .select('*')
    .eq('project_id', projectId!)
    .order('due_date', { ascending: true })
  if (milestoneId) query = query.eq('milestone_id', milestoneId)
  const { data: tasks, error } = await query
  throwIfDbError(error)

  const assigneeIds = Array.from(new Set((tasks ?? []).map((t) => t.assignee_id).filter(Boolean))) as string[]
  const { data: profiles } = assigneeIds.length
    ? await supabase.from('profiles').select('id, full_name, email').in('id', assigneeIds)
    : { data: [] }

  return NextResponse.json({
    tasks: (tasks ?? []).map((t) => ({
      ...t,
      assignee: profiles?.find((p) => p.id === t.assignee_id) ?? null,
    })),
  })
})

export const POST = apiRoute(async (req) => {
  const { projectId, milestoneId, title, description, assigneeId, due_date, priority, status } = await req.json()
  if (!title) throw new ApiError(400, 'Missing title')
  const { supabase, user } = await requireMember(projectId)
  await assertAssignable(supabase, projectId, assigneeId)

  const { data: task, error } = await supabase
    .from('tasks')
    .insert({
      project_id: projectId,
      milestone_id: milestoneId ?? null,
      title,
      description: description ?? null,
      assignee_id: assigneeId ?? null,
      due_date: due_date ?? null,
      priority: priority ?? 'medium',
      status: status ?? 'not_started',
      created_by: user.id,
    })
    .select()
    .single()
  throwIfDbError(error)

  if (task!.assignee_id && task!.assignee_id !== user.id) {
    const { data: project } = await supabase.from('projects').select('name').eq('id', projectId).single()
    await createNotification({
      userId: task!.assignee_id,
      type: 'task_assigned',
      payload: { taskId: task!.id, taskTitle: title, projectId, projectName: project?.name ?? '' },
    })
  }

  await logActivity({
    projectId,
    actorId: user.id,
    entityType: 'task',
    entityId: task!.id,
    action: 'created',
    meta: { title: task!.title },
  })

  return NextResponse.json({ task })
})
