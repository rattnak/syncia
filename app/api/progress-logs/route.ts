import { NextResponse } from 'next/server'
import { ApiError, apiRoute, requireMember, throwIfDbError } from '@/lib/api/auth'

export const GET = apiRoute(async (req) => {
  const projectId = req.nextUrl.searchParams.get('projectId')
  const { supabase } = await requireMember(projectId)
  const { data: logs, error } = await supabase
    .from('progress_logs')
    .select('id, title, description, status, created_at, updated_at, user_id')
    .eq('project_id', projectId!)
    .order('created_at', { ascending: false })
  throwIfDbError(error)

  const userIds = Array.from(new Set((logs ?? []).map((l) => l.user_id)))
  const { data: profiles } = userIds.length
    ? await supabase.from('profiles').select('id, full_name, email').in('id', userIds)
    : { data: [] }

  return NextResponse.json({
    logs: (logs ?? []).map((l) => ({
      ...l,
      author: profiles?.find((p) => p.id === l.user_id) ?? null,
    })),
  })
})

export const POST = apiRoute(async (req) => {
  const { projectId, title, description, status } = await req.json()
  if (!title) throw new ApiError(400, 'Missing title')
  const { supabase, user } = await requireMember(projectId)
  const { data: log, error } = await supabase
    .from('progress_logs')
    .insert({
      project_id: projectId,
      user_id: user.id,
      title,
      description: description ?? null,
      status: status ?? 'not_started',
    })
    .select()
    .single()
  throwIfDbError(error)
  return NextResponse.json({ log })
})
