import { NextResponse } from 'next/server'
import { ApiError, apiRoute, assertAssignable, requireTask, throwIfDbError } from '@/lib/api/auth'

export const GET = apiRoute(async (_req, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params
  const { supabase } = await requireTask(id)
  const { data: subtasks, error } = await supabase
    .from('subtasks')
    .select('*')
    .eq('task_id', id)
    .order('created_at', { ascending: true })
  throwIfDbError(error)
  return NextResponse.json({ subtasks })
})

export const POST = apiRoute(async (req, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params
  const { title, assigneeId, due_date } = await req.json()
  if (!title) throw new ApiError(400, 'Missing title')
  const { supabase, user, task } = await requireTask(id)
  await assertAssignable(supabase, task.project_id, assigneeId)

  const { data: subtask, error } = await supabase
    .from('subtasks')
    .insert({
      task_id: id,
      title,
      is_completed: false,
      assignee_id: assigneeId ?? null,
      due_date: due_date ?? null,
      created_by: user.id,
    })
    .select()
    .single()
  throwIfDbError(error)
  return NextResponse.json({ subtask })
})
