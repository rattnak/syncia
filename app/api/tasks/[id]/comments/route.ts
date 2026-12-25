import { NextResponse } from 'next/server'
import { ApiError, apiRoute, requireTask, throwIfDbError } from '@/lib/api/auth'
import { logActivity } from '@/lib/activity'

export const GET = apiRoute(async (_req, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params
  const { supabase } = await requireTask(id)
  const { data: comments, error } = await supabase
    .from('task_comments')
    .select('*, author:profiles(id, full_name, email)')
    .eq('task_id', id)
    .order('created_at', { ascending: true })
  throwIfDbError(error)
  return NextResponse.json({ comments })
})

export const POST = apiRoute(async (req, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params
  const { body } = await req.json()
  if (!body?.trim()) throw new ApiError(400, 'Missing body')
  const { supabase, user, task } = await requireTask(id)

  const { data: comment, error } = await supabase
    .from('task_comments')
    .insert({ task_id: id, user_id: user.id, body: body.trim() })
    .select('*, author:profiles(id, full_name, email)')
    .single()
  throwIfDbError(error)

  await logActivity({
    projectId: task.project_id,
    actorId: user.id,
    entityType: 'comment',
    entityId: (comment as unknown as { id: string }).id,
    action: 'commented',
    meta: { taskId: id, taskTitle: task.title },
  })
  return NextResponse.json({ comment })
})
