import type { Database, TaskPriority, TaskStatus } from '@/types/database'

type Task = Database['public']['Tables']['tasks']['Row']

export interface TaskPatch {
  title?: string
  description?: string | null
  assigneeId?: string | null
  due_date?: string | null
  priority?: TaskPriority
  status?: TaskStatus
  milestoneId?: string | null
}

/**
 * The fields a request really changes. The task panel always sends every field,
 * so this is what tells "only the status changed" apart from a full edit.
 */
export function taskChanges(task: Task, patch: TaskPatch) {
  const next = {
    title: patch.title,
    description: patch.description,
    assignee_id: patch.assigneeId,
    due_date: patch.due_date,
    priority: patch.priority,
    status: patch.status,
    milestone_id: patch.milestoneId,
  }
  // An empty box and "not set" mean the same thing.
  return Object.fromEntries(
    Object.entries(next).filter(
      ([field, value]) => value !== undefined && (value || null) !== (task[field as keyof Task] || null)
    )
  ) as Partial<{ [K in keyof typeof next]: Exclude<(typeof next)[K], undefined> }>
}
