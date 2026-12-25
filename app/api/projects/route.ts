import { NextResponse } from 'next/server'
import { ApiError, apiRoute, requireUser, throwIfDbError } from '@/lib/api/auth'
import { isDemo } from '@/lib/demo'

export const GET = apiRoute(async () => {
  const { supabase, user } = await requireUser()
  const { data: projects, error } = await supabase
    .from('project_members')
    .select('role, status, projects(id, name, description, created_at)')
    .eq('user_id', user.id)
    .eq('status', 'active')
  throwIfDbError(error)
  return NextResponse.json({ projects: projects ?? [] })
})

export const POST = apiRoute(async (req) => {
  const { name, description } = await req.json()
  if (!name) throw new ApiError(400, 'Missing name')

  // Demo mode: skip real DB, return an existing mock project so the router can navigate to it
  if (await isDemo()) {
    return NextResponse.json({
      project: {
        id: 'proj-001',
        name,
        description: description ?? null,
        created_at: new Date().toISOString(),
        teams_channel_id: null,
        teams_channel_url: null,
      },
    })
  }

  const { supabase } = await requireUser()
  const { data: project, error } = await supabase.rpc('create_project', {
    p_name: name,
    p_description: description ?? null,
  })
  throwIfDbError(error)

  return NextResponse.json({ project })
})
