import { NextResponse } from 'next/server'
import { apiRoute, assertAssignable, requireTask, throwIfDbError } from '@/lib/api/auth'

type Context = { params: Promise<{ id: string; subId: string }> }

export const PATCH = apiRoute(async (req, { params }: Context) => {
  const { id, subId } = await params
  const { supabase, task } = await requireTask(id)
  const body = await req.json() as { title?: string; is_completed?: boolean; assigneeId?: string | null; due_date?: string | null }
  await assertAssignable(supabase, task.project_id, body.assigneeId)

  const { data: subtask, error } = await supabase
    .from('subtasks')
    .update({
      ...(body.title !== undefined && { title: body.title }),
      ...(body.is_completed !== undefined && { is_completed: body.is_completed }),
      ...(body.assigneeId !== undefined && { assignee_id: body.assigneeId }),
      ...(body.due_date !== undefined && { due_date: body.due_date }),
    })
    .eq('id', subId)
    .eq('task_id', id)
    .select()
    .single()
  throwIfDbError(error)
  return NextResponse.json({ subtask })
})

export const DELETE = apiRoute(async (_req, { params }: Context) => {
  const { id, subId } = await params
  const { supabase } = await requireTask(id)
  const { error } = await supabase.from('subtasks').delete().eq('id', subId).eq('task_id', id)
  throwIfDbError(error)
  return NextResponse.json({ success: true })
})
