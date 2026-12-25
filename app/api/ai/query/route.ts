import { NextResponse } from 'next/server'
import { ApiError, apiRoute, requireMember, requireUser, throwIfDbError } from '@/lib/api/auth'
import { createAdminClient } from '@/lib/supabase/admin'
import { runAgentQuery } from '@/lib/ai/agent'
import { isDemo } from '@/lib/demo'

export const POST = apiRoute(async (req) => {
  // Demo mode: return a canned answer. Demo visitors are anonymous, so this must
  // stay ahead of everything else or they could run up real AI charges.
  if (await isDemo()) {
    const { query } = await req.json()
    return NextResponse.json({
      answer: `[Demo] This is a simulated AI response to: "${query}". In production this would be answered by Claude using live project data.`,
    })
  }

  const { query, projectId, subjectUserId } = await req.json()
  if (!query) throw new ApiError(400, 'Missing query')
  const { supabase, user } = projectId ? await requireMember(projectId) : await requireUser()

  let logsQuery = supabase.from('progress_logs').select('title,description,status,created_at')
  if (projectId) logsQuery = logsQuery.eq('project_id', projectId)
  if (subjectUserId) logsQuery = logsQuery.eq('user_id', subjectUserId)
  const { data: logs } = await logsQuery.order('created_at', { ascending: false }).limit(30)

  // Fetch tasks and milestones for richer AI context
  let tasks: Array<{ title: string; status: string; assignee: string | null; due_date: string | null; priority: string }> = []
  let milestones: Array<{ title: string; status: string; target_date: string | null }> = []

  if (projectId) {
    const { data: taskRows } = await supabase
      .from('tasks')
      .select('title, status, due_date, priority, assignee_id')
      .eq('project_id', projectId)
      .not('status', 'in', '(cancelled)')
      .order('due_date', { ascending: true })
      .limit(40)

    const assigneeIds = Array.from(new Set((taskRows ?? []).map((t) => t.assignee_id).filter(Boolean))) as string[]
    const { data: assigneeProfiles } = assigneeIds.length
      ? await supabase.from('profiles').select('id, full_name, email').in('id', assigneeIds)
      : { data: [] }

    tasks = (taskRows ?? []).map((t) => ({
      title: t.title,
      status: t.status,
      due_date: t.due_date,
      priority: t.priority,
      assignee: assigneeProfiles?.find((p) => p.id === t.assignee_id)?.full_name
        ?? assigneeProfiles?.find((p) => p.id === t.assignee_id)?.email
        ?? null,
    }))

    const { data: msRows } = await supabase
      .from('milestones')
      .select('title, status, target_date')
      .eq('project_id', projectId)
      .not('status', 'in', '(cancelled)')
      .order('target_date', { ascending: true })

    milestones = (msRows ?? []).map((m) => ({ title: m.title, status: m.status, target_date: m.target_date }))
  }

  // Take the heart first, so that parallel requests cannot spend the same one,
  // and give it back if the call fails.
  const { error: heartError } = await supabase.rpc('consume_heart')
  throwIfDbError(heartError)

  let answer: string
  try {
    answer = await runAgentQuery({
      requesterId: user.id,
      subjectUserId,
      projectId,
      query,
      progressLogs: logs ?? [],
      tasks,
      milestones,
    })
  } catch (err: unknown) {
    console.error('[ai] query failed:', err)
    await createAdminClient().rpc('refund_heart', { p_user_id: user.id })
    throw new ApiError(502, 'The AI assistant is not available right now. You were not charged a heart.')
  }

  return NextResponse.json({ answer })
})
