import { NextResponse } from 'next/server'
import { ApiError, apiRoute, requireUser, throwIfDbError } from '@/lib/api/auth'

// Both take ?projectId=xxx&userId=xxx. The database checks that the caller is a
// leader and that the project always keeps at least one.
function readTarget(params: URLSearchParams) {
  const p_project_id = params.get('projectId')
  const p_user_id = params.get('userId')
  if (!p_project_id || !p_user_id) throw new ApiError(400, 'Missing projectId or userId.')
  return { p_project_id, p_user_id }
}

// Remove a member
export const DELETE = apiRoute(async (req) => {
  const target = readTarget(req.nextUrl.searchParams)
  const { supabase, user } = await requireUser()
  if (target.p_user_id === user.id) throw new ApiError(400, 'Use the leave action to remove yourself.')
  const { error } = await supabase.rpc('remove_member', target)
  throwIfDbError(error)
  return NextResponse.json({ success: true })
})

// Change a member's role. Body: { role: 'leader' | 'member' }
export const PATCH = apiRoute(async (req) => {
  const target = readTarget(req.nextUrl.searchParams)
  const { role } = await req.json()
  const { supabase } = await requireUser()
  const { error } = await supabase.rpc('set_member_role', { ...target, p_role: role })
  throwIfDbError(error)
  return NextResponse.json({ success: true })
})
