import { NextResponse } from 'next/server'
import { ApiError, apiRoute, requireMember, throwIfDbError } from '@/lib/api/auth'

export const GET = apiRoute(async (req) => {
  const projectId = req.nextUrl.searchParams.get('projectId')
  const { supabase } = await requireMember(projectId)
  const { data: milestones, error } = await supabase
    .from('milestones')
    .select('*')
    .eq('project_id', projectId!)
    .order('target_date', { ascending: true })
  throwIfDbError(error)
  return NextResponse.json({ milestones })
})

export const POST = apiRoute(async (req) => {
  const { projectId, title, description, target_date } = await req.json()
  if (!title) throw new ApiError(400, 'Missing title')
  const { supabase, user } = await requireMember(projectId)
  const { data: milestone, error } = await supabase
    .from('milestones')
    .insert({
      project_id: projectId,
      title,
      description: description ?? null,
      target_date: target_date ?? null,
      status: 'open' as const,
      created_by: user.id,
    })
    .select()
    .single()
  throwIfDbError(error)
  return NextResponse.json({ milestone })
})
