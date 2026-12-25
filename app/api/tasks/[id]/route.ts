import { NextResponse } from 'next/server'
import { ApiError, apiRoute, assertAssignable, requireTask, throwIfDbError } from '@/lib/api/auth'
import { taskChanges, type TaskPatch } from '@/lib/tasks'
import { createNotification } from '@/lib/notifications'

export const PATCH = apiRoute(async (req, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params
  const { supabase, user, role, task: existing } = await requireTask(id)

  const changes = taskChanges(existing, await req.json() as TaskPatch)
  const changed = Object.keys(changes)
  if (!changed.length) return NextResponse.json({ task: existing })

  const canEdit = role === 'leader' || existing.created_by === user.id
  if (!canEdit) {
    if (existing.assignee_id !== user.id) {
      throw new ApiError(403, 'Only a leader, the creator or the assignee can update this task.')
    }
    if (changed.some((field) => field !== 'status')) {
      throw new ApiError(403, 'As the assignee you can change the status. Ask a leader to change anything else.')
    }
  }
  await assertAssignable(supabase, existing.project_id, changes.assignee_id)

  const { data: task, error } = await supabase
    .from('tasks')
    .update({ ...changes, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select()
    .single()
  throwIfDbError(error)

  if (changes.assignee_id && changes.assignee_id !== user.id) {
    const { data: project } = await supabase.from('projects').select('name').eq('id', existing.project_id).single()
    await createNotification({
      userId: changes.assignee_id,
      type: 'task_assigned',
      payload: { taskId: id, taskTitle: task!.title, projectId: existing.project_id, projectName: project?.name ?? '' },
    })
  }

  return NextResponse.json({ task })
})

export const DELETE = apiRoute(async (_req, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params
  const { supabase, user, role, task } = await requireTask(id)
  if (role !== 'leader' && task.created_by !== user.id) {
    throw new ApiError(403, 'Only a leader or the person who created this task can delete it.')
  }
  const { error } = await supabase.from('tasks').delete().eq('id', id)
  throwIfDbError(error)
  return NextResponse.json({ success: true })
})
