import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { ApiError, apiRoute, requireUser, throwIfDbError } from '@/lib/api/auth'
import { createTeamsChannel } from '@/lib/graph/client'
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

  // Provision a private Teams channel using the creating user's delegated token.
  // Non-blocking: silently skipped if GRAPH_TEAM_ID is not set or the user has no Graph token.
  if (process.env.GRAPH_TEAM_ID) {
    try {
      const session = await getServerSession(authOptions)
      if (session?.accessToken) {
        const channel = await createTeamsChannel(
          project!.name,
          project!.description ?? `Syncia project: ${project!.name}`,
          session.accessToken
        )
        await supabase
          .from('projects')
          .update({ teams_channel_id: channel.id, teams_channel_url: channel.webUrl })
          .eq('id', project!.id)
        project!.teams_channel_id = channel.id
        project!.teams_channel_url = channel.webUrl
      }
    } catch (err) {
      console.error('[Teams] Channel provisioning failed (non-fatal):', err)
    }
  }

  return NextResponse.json({ project })
})
