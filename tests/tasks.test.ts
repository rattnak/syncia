import { describe, expect, it } from 'vitest'
import { taskChanges } from '@/lib/tasks'

const task = {
  id: 't', project_id: 'p', milestone_id: null, title: 'Task', description: null, assignee_id: 'u',
  due_date: '2027-01-10', priority: 'medium' as const, status: 'not_started' as const,
  created_by: 'c', created_at: '', updated_at: '',
}

describe('taskChanges', () => {
  it('finds a status change inside a full save from the task panel', () => {
    expect(taskChanges(task, {
      title: 'Task', description: '', assigneeId: 'u', due_date: '2027-01-10', priority: 'medium', status: 'done',
    })).toEqual({ status: 'done' })
  })
  it('keeps cleared fields and ignores missing ones', () => {
    expect(taskChanges(task, { assigneeId: null, due_date: null })).toEqual({ assignee_id: null, due_date: null })
    expect(taskChanges(task, {})).toEqual({})
  })
})
