import { NextResponse } from 'next/server'
import { ApiError, apiRoute, requireMember, requireUser, throwIfDbError } from '@/lib/api/auth'

// The signed-in user's own sharing choice for a project
export const GET = apiRoute(async (req) => {
  const projectId = req.nextUrl.searchParams.get('projectId')
  const { supabase, user } = await requireMember(projectId)
  const { data } = await supabase
    .from('project_members')
    .select('share_with_supervisor, supervisor_id')
    .eq('project_id', projectId!)
    .eq('user_id', user.id)
    .eq('status', 'active')
    .single()
  return NextResponse.json({ sharing: data ?? null })
})

export const PATCH = apiRoute(async (req) => {
  const { projectId, shareWithSupervisor, supervisorId } = await req.json() as {
    projectId?: string
    shareWithSupervisor?: boolean
    supervisorId?: string | null
  }
  if (!projectId || typeof shareWithSupervisor !== 'boolean') {
    throw new ApiError(400, 'Missing projectId or shareWithSupervisor.')
  }
  const { supabase } = await requireUser()
  const { error } = await supabase.rpc('set_sharing', {
    p_project_id: projectId,
    p_share: shareWithSupervisor,
    p_supervisor_id: supervisorId ?? null,
  })
  throwIfDbError(error)
  return NextResponse.json({
    sharing: { share_with_supervisor: shareWithSupervisor, supervisor_id: supervisorId ?? null },
  })
})
