import { NextResponse } from 'next/server'
import { apiRoute, requireUser, throwIfDbError } from '@/lib/api/auth'

export const GET = apiRoute(async () => {
  const { supabase } = await requireUser()
  const { data: hearts, error } = await supabase.rpc('get_hearts')
  throwIfDbError(error)
  return NextResponse.json({
    remaining: hearts!.remaining,
    daily_limit: hearts!.daily_limit,
    last_reset: hearts!.last_reset,
  })
})
