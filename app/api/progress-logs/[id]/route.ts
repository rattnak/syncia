import { NextResponse } from 'next/server'
import { apiRoute, requireUser, throwIfDbError } from '@/lib/api/auth'
import type { ProgressStatus } from '@/types/database'

export const PATCH = apiRoute(async (req, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params
  const { supabase, user } = await requireUser()
  const body = await req.json() as { title?: string; description?: string | null; status?: ProgressStatus }
  const { data: log, error } = await supabase
    .from('progress_logs')
    .update({
      ...(body.title !== undefined && { title: body.title }),
      ...(body.description !== undefined && { description: body.description }),
      ...(body.status !== undefined && { status: body.status }),
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .eq('user_id', user.id)
    .select()
    .single()
  throwIfDbError(error)
  return NextResponse.json({ log })
})

export const DELETE = apiRoute(async (_req, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params
  const { supabase, user } = await requireUser()
  const { error } = await supabase.from('progress_logs').delete().eq('id', id).eq('user_id', user.id)
  throwIfDbError(error)
  return NextResponse.json({ success: true })
})
