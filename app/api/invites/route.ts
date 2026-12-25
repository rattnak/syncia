import { NextResponse } from 'next/server'
import { ApiError, apiRoute, requireMember, throwIfDbError } from '@/lib/api/auth'
import { isDemo } from '@/lib/demo'
import { createNotification } from '@/lib/notifications'
import { createAdminClient } from '@/lib/supabase/admin'

const inviteUrl = (token: string) =>
  `${process.env.NEXT_PUBLIC_SITE_URL ?? process.env.NEXTAUTH_URL ?? 'http://localhost:3000'}/invites/${token}`

export const POST = apiRoute(async (req) => {
  const { projectId, email } = await req.json()

  // Demo mode: return a fake but usable invite link
  if (await isDemo()) {
    return NextResponse.json({ inviteUrl: inviteUrl('demo-invite-token-001'), email })
  }

  if (!projectId || typeof email !== 'string') throw new ApiError(400, 'Missing required fields.')
  const invitedEmail = email.toLowerCase().trim()
  if (!invitedEmail.endsWith('@fhsu.edu')) {
    throw new ApiError(400, 'Invitees must have an FHSU email address (@fhsu.edu).')
  }
  const { supabase, user } = await requireMember(projectId, 'leader')

  // Re-use a pending invite for this person if it still works
  const { data: existing } = await supabase
    .from('invites')
    .select('token')
    .eq('project_id', projectId)
    .eq('invited_email', invitedEmail)
    .eq('status', 'pending')
    .gt('expires_at', new Date().toISOString())
    .limit(1)
  if (existing?.length) {
    return NextResponse.json({ inviteUrl: inviteUrl(existing[0].token), email: invitedEmail, reused: true })
  }

  const token = crypto.randomUUID()
  const { error } = await supabase.from('invites').insert({
    project_id: projectId,
    invited_email: invitedEmail,
    invited_by: user.id,
    token,
    status: 'pending',
    expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
  })
  throwIfDbError(error)

  // Notify them in the app if they already have an account. Leaders cannot look
  // up people outside their projects, so the server does it.
  const { data: invited } = await createAdminClient()
    .from('profiles').select('id').eq('email', invitedEmail).single()
  if (invited) {
    const { data: project } = await supabase.from('projects').select('name').eq('id', projectId).single()
    await createNotification({
      userId: invited.id,
      type: 'invite_received',
      payload: { token, projectId, projectName: project?.name ?? '' },
    })
  }

  return NextResponse.json({ inviteUrl: inviteUrl(token), email: invitedEmail })
})
