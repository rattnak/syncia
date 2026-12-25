import { NextResponse, type NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import type { MemberRole } from '@/types/database'

/** Throw inside an apiRoute() handler to end the request with this status. */
export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}

type Handler<C> = (req: NextRequest, ctx: C) => Promise<Response>

/** Wraps a route handler so that thrown errors become JSON responses. */
export function apiRoute<C = { params: Promise<Record<string, string>> }>(handler: Handler<C>): Handler<C> {
  return async (req, ctx) => {
    try {
      return await handler(req, ctx)
    } catch (err) {
      if (err instanceof ApiError) {
        return NextResponse.json({ error: err.message }, { status: err.status })
      }
      if (err instanceof SyntaxError) {
        return NextResponse.json({ error: 'Invalid JSON.' }, { status: 400 })
      }
      // Next.js signals such as "this route is dynamic" are errors with a digest.
      // Swallowing them would make the build cache the error page for everyone.
      if (typeof err === 'object' && err !== null && 'digest' in err) throw err
      console.error(`[api] ${req.method} ${req.nextUrl.pathname}`, err)
      return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 })
    }
  }
}

/**
 * Turns a Supabase error into an ApiError. Our database functions raise codes
 * such as PT403, whose number is the HTTP status and whose message is written
 * for users. Anything else is logged and kept out of the response.
 */
export function throwIfDbError(error: { code?: string; message: string } | null): void {
  if (!error) return
  const status = /^PT(\d{3})$/.exec(error.code ?? '')?.[1]
  if (status) throw new ApiError(Number(status), error.message)
  throw new Error(`Database error ${error.code ?? ''}: ${error.message}`)
}

export async function requireUser() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new ApiError(401, 'Unauthorized')
  return { supabase, user }
}

/** The signed-in user must be an active member of the project (or a leader, if asked). */
export async function requireMember(projectId: string | null | undefined, role?: MemberRole) {
  if (!projectId) throw new ApiError(400, 'Missing projectId')
  const { supabase, user } = await requireUser()

  const { data: membership } = await supabase
    .from('project_members')
    .select('role')
    .eq('project_id', projectId)
    .eq('user_id', user.id)
    .eq('status', 'active')
    .single()

  if (!membership) throw new ApiError(403, 'You are not an active member of this project.')
  if (role === 'leader' && membership.role !== 'leader') {
    throw new ApiError(403, 'Only project leaders can do that.')
  }
  return { supabase, user, role: membership.role }
}

/** Loads a task, provided the signed-in user is a member of its project. */
export async function requireTask(taskId: string) {
  const { supabase } = await requireUser()
  const { data: task } = await supabase.from('tasks').select('*').eq('id', taskId).single()
  if (!task) throw new ApiError(404, 'Task not found.')
  return { ...(await requireMember(task.project_id)), task }
}

/** Work can only be assigned to active members of the project. */
export async function assertAssignable(
  supabase: Awaited<ReturnType<typeof createClient>>,
  projectId: string,
  assigneeId: string | null | undefined
) {
  if (!assigneeId) return
  const { data } = await supabase
    .from('project_members')
    .select('id')
    .eq('project_id', projectId)
    .eq('user_id', assigneeId)
    .eq('status', 'active')
    .single()
  if (!data) throw new ApiError(400, 'That person is not an active member of this project.')
}
