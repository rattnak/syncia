import { NextResponse } from 'next/server'
import { apiRoute, requireUser, throwIfDbError } from '@/lib/api/auth'

export const PATCH = apiRoute(async (_req, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params
  const { supabase, user } = await requireUser()
  const { error } = await supabase
    .from('notifications')
    .update({ is_read: true })
    .eq('id', id)
    .eq('user_id', user.id)
  throwIfDbError(error)
  return NextResponse.json({ success: true })
})
