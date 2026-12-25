import { NextResponse } from 'next/server'
import { apiRoute, requireUser, throwIfDbError } from '@/lib/api/auth'

export const GET = apiRoute(async () => {
  const { supabase, user } = await requireUser()
  const { data: notifications, error } = await supabase
    .from('notifications')
    .select('*')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(20)
  throwIfDbError(error)
  return NextResponse.json({ notifications })
})
