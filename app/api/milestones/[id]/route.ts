import { NextResponse } from 'next/server'
import { ApiError, apiRoute, requireMember, requireUser, throwIfDbError } from '@/lib/api/auth'
import type { MilestoneStatus } from '@/types/database'

async function requireMilestone(id: string) {
  const { supabase } = await requireUser()
  const { data: milestone } = await supabase
    .from('milestones').select('project_id, created_by').eq('id', id).single()
  if (!milestone) throw new ApiError(404, 'Milestone not found.')
  return { ...(await requireMember(milestone.project_id)), milestone }
}

export const PATCH = apiRoute(async (req, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params
  const { supabase, user, role, milestone: existing } = await requireMilestone(id)
  if (role !== 'leader' && existing.created_by !== user.id) {
    throw new ApiError(403, 'Only a leader or the person who created this milestone can edit it.')
  }

  const body = await req.json() as { title?: string; description?: string | null; target_date?: string | null; status?: MilestoneStatus }
  const { data: milestone, error } = await supabase
    .from('milestones')
    .update({
      ...(body.title !== undefined && { title: body.title }),
      ...(body.description !== undefined && { description: body.description }),
      ...(body.target_date !== undefined && { target_date: body.target_date }),
      ...(body.status !== undefined && { status: body.status }),
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select()
    .single()
  throwIfDbError(error)
  return NextResponse.json({ milestone })
})

export const DELETE = apiRoute(async (_req, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params
  const { supabase, role } = await requireMilestone(id)
  if (role !== 'leader') throw new ApiError(403, 'Only project leaders can delete milestones.')
  const { error } = await supabase.from('milestones').delete().eq('id', id)
  throwIfDbError(error)
  return NextResponse.json({ success: true })
})
