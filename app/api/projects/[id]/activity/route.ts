import { NextResponse } from 'next/server'
import { apiRoute, requireMember, throwIfDbError } from '@/lib/api/auth'

export const GET = apiRoute(async (_req, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params
  const { supabase } = await requireMember(id)
  const { data: activity, error } = await supabase
    .from('activity_feed')
    .select('*, actor:profiles(id, full_name, email)')
    .eq('project_id', id)
    .order('created_at', { ascending: false })
    .limit(50)
  throwIfDbError(error)
  return NextResponse.json({ activity })
})
