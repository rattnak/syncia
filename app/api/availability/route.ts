import { NextResponse } from 'next/server'
import { ApiError, apiRoute, requireMember, requireUser, throwIfDbError } from '@/lib/api/auth'

// Activate focus mode: set focused projects, mark others unavailable
export const POST = apiRoute(async (req) => {
  const { focusedProjectIds } = await req.json() as { focusedProjectIds?: string[] }
  if (!Array.isArray(focusedProjectIds)) throw new ApiError(400, 'Missing focusedProjectIds')
  const { supabase, user } = await requireUser()

  const { data: memberships } = await supabase
    .from('project_members')
    .select('project_id')
    .eq('user_id', user.id)
    .eq('status', 'active')
  if (!memberships?.length) return NextResponse.json({ success: true })

  const { error } = await supabase.from('availability').upsert(
    memberships.map((m) => ({
      user_id: user.id,
      project_id: m.project_id,
      is_focused: focusedProjectIds.includes(m.project_id),
      updated_at: new Date().toISOString(),
    })),
    { onConflict: 'user_id,project_id' }
  )
  throwIfDbError(error)
  return NextResponse.json({ success: true })
})

export const GET = apiRoute(async (req) => {
  const projectId = req.nextUrl.searchParams.get('projectId')
  const { supabase } = await requireMember(projectId)
  const { data, error } = await supabase
    .from('availability')
    .select('user_id, is_focused, updated_at, profiles(full_name, email)')
    .eq('project_id', projectId!)
  throwIfDbError(error)
  return NextResponse.json({ availability: data ?? [] })
})
