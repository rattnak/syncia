import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { ApiError, apiRoute, requireUser, throwIfDbError } from '@/lib/api/auth'
import { addTeamsChannelMember } from '@/lib/graph/client'
import { isDemo } from '@/lib/demo'

// Body: { action: 'accept' | 'decline' }
export const POST = apiRoute(async (req, { params }: { params: Promise<{ token: string }> }) => {
  const { token } = await params
  const { action } = await req.json()
  if (action !== 'accept' && action !== 'decline') {
    throw new ApiError(400, 'Action must be accept or decline.')
  }

  // Demo mode: always succeed
  if (await isDemo()) return NextResponse.json({ success: true, action })

  const { supabase } = await requireUser()
  const { data: projectId, error } = await supabase.rpc('respond_to_invite', {
    p_token: token,
    p_accept: action === 'accept',
  })
  throwIfDbError(error)

  if (action === 'accept' && process.env.GRAPH_TEAM_ID) {
    try {
      const { data: project } = await supabase
        .from('projects').select('teams_channel_id').eq('id', projectId!).single()
      const session = await getServerSession(authOptions)
      if (project?.teams_channel_id && session?.aadObjectId && session.accessToken) {
        await addTeamsChannelMember(project.teams_channel_id, session.aadObjectId, session.accessToken)
      }
    } catch (err) {
      console.error('[Teams] Failed to add member to channel (non-fatal):', err)
    }
  }

  return NextResponse.json({ success: true, action, projectId })
})
