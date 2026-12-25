import { NextResponse } from 'next/server'
import { ApiError, apiRoute, requireTask, throwIfDbError } from '@/lib/api/auth'

export const DELETE = apiRoute(async (
  _req,
  { params }: { params: Promise<{ id: string; commentId: string }> }
) => {
  const { id, commentId } = await params
  const { supabase, user } = await requireTask(id)
  const { data: comment } = await supabase
    .from('task_comments').select('user_id').eq('id', commentId).eq('task_id', id).single()
  if (!comment) throw new ApiError(404, 'Comment not found.')
  if (comment.user_id !== user.id) throw new ApiError(403, 'You can only delete your own comments.')

  const { error } = await supabase.from('task_comments').delete().eq('id', commentId)
  throwIfDbError(error)
  return NextResponse.json({ ok: true })
})
