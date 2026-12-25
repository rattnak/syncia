import { NextResponse } from 'next/server'
import { ApiError, apiRoute, requireUser, throwIfDbError } from '@/lib/api/auth'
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

  return NextResponse.json({ success: true, action, projectId })
})
