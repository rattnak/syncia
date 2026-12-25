import { NextResponse } from 'next/server'
import { apiRoute, requireUser, throwIfDbError } from '@/lib/api/auth'

export const POST = apiRoute(async () => {
  const { supabase, user } = await requireUser()
  const { error } = await supabase
    .from('notifications')
    .update({ is_read: true })
    .eq('user_id', user.id)
    .eq('is_read', false)
  throwIfDbError(error)
  return NextResponse.json({ success: true })
})
