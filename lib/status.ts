import type { Tone } from '@/components/ui/badge'
import type { MilestoneStatus, TaskPriority, TaskStatus } from '@/types/database'

type Meta = { label: string; tone: Tone }

export const TASK_STATUS: Record<TaskStatus, Meta> = {
  not_started: { label: 'Not started', tone: 'gray' },
  in_progress: { label: 'In progress', tone: 'blue' },
  done: { label: 'Done', tone: 'green' },
  cancelled: { label: 'Cancelled', tone: 'gray' },
}

export const LOG_STATUS = {
  in_progress: TASK_STATUS.in_progress,
  done: TASK_STATUS.done,
  not_started: TASK_STATUS.not_started,
}

export const MILESTONE_STATUS: Record<MilestoneStatus, Meta> = {
  open: { label: 'Open', tone: 'gray' },
  in_progress: { label: 'In progress', tone: 'blue' },
  completed: { label: 'Completed', tone: 'green' },
  cancelled: { label: 'Cancelled', tone: 'gray' },
}

export const PRIORITY: Record<TaskPriority, Meta> = {
  high: { label: 'High', tone: 'red' },
  medium: { label: 'Medium', tone: 'amber' },
  low: { label: 'Low', tone: 'gray' },
}
