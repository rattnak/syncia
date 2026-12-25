import { NextResponse } from 'next/server'
import { ApiError, apiRoute, requireMember, requireUser, throwIfDbError } from '@/lib/api/auth'

// Edit name or description (leaders only)
export const PATCH = apiRoute(async (req, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params
  const { supabase } = await requireMember(id, 'leader')

  const body = await req.json()
  const updates: { name?: string; description?: string | null } = {}
  if (typeof body.name === 'string' && body.name.trim()) updates.name = body.name.trim()
  if ('description' in body) updates.description = body.description?.trim() || null
  if (!Object.keys(updates).length) throw new ApiError(400, 'Nothing to update.')

  const { error } = await supabase.from('projects').update(updates).eq('id', id)
  throwIfDbError(error)
  return NextResponse.json({ success: true, updates })
})

// Body: { action: 'leave' | 'delete' }
export const DELETE = apiRoute(async (req, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params
  const { action } = await req.json()

  if (action === 'delete') {
    const { supabase } = await requireMember(id, 'leader')
    const { error } = await supabase.from('projects').delete().eq('id', id)
    throwIfDbError(error)
  } else if (action === 'leave') {
    const { supabase } = await requireUser()
    const { error } = await supabase.rpc('leave_project', { p_project_id: id })
    throwIfDbError(error)
  } else {
    throw new ApiError(400, 'Invalid action.')
  }
  return NextResponse.json({ success: true })
})
