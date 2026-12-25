'use client'

import { ChevronRight, Flag, ListChecks, Plus, Trash2 } from 'lucide-react'
import { useState, type Dispatch, type FormEvent, type SetStateAction } from 'react'
import { Avatar } from '@/components/ui/avatar'
import { BadgeSelect } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardHeader, EmptyState } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/ui/dialog'
import { Field, Input, Select } from '@/components/ui/field'
import { useToast } from '@/components/ui/toast'
import { api } from '@/lib/fetcher'
import { dueInfo, formatDay } from '@/lib/format'
import { MILESTONE_STATUS, PRIORITY, TASK_STATUS } from '@/lib/status'
import { cn } from '@/lib/utils'
import type { Milestone, Subtask, Task, TaskPriority, TaskStatus } from '@/types/database'
import { nameOf, type People, type Person } from './types'

const NO_MILESTONE = 'none'
const DUE_TONE = { overdue: 'text-red-700 font-medium', soon: 'text-amber-800 font-medium', later: 'text-gray-600' }

interface Props {
  projectId: string
  me: string
  isLeader: boolean
  milestones: Milestone[]
  setMilestones: Dispatch<SetStateAction<Milestone[]>>
  tasks: Task[]
  setTasks: Dispatch<SetStateAction<Task[]>>
  subtasks: Subtask[]
  assignable: Person[]
  people: People
  onOpenTask: (id: string) => void
}

export default function TaskBoard(props: Props) {
  const { projectId, me, isLeader, milestones, setMilestones, tasks, setTasks, subtasks, assignable, people, onOpenTask } = props
  const toast = useToast()
  const [assignee, setAssignee] = useState('')
  const [priority, setPriority] = useState('')
  const [status, setStatus] = useState('')
  const [closed, setClosed] = useState<Record<string, boolean>>({})
  const [addingTo, setAddingTo] = useState<string | null>(null)
  const [addingMilestone, setAddingMilestone] = useState(false)
  const [toDelete, setToDelete] = useState<Milestone | null>(null)

  const filtering = Boolean(assignee || priority || status)
  const visible = tasks.filter((t) =>
    (!assignee || t.assignee_id === assignee) && (!priority || t.priority === priority) && (!status || t.status === status))

  // Show the change at once, and put the old value back if saving fails.
  async function changeTaskStatus(task: Task, next: TaskStatus) {
    const set = (value: TaskStatus) => setTasks((all) => all.map((t) => (t.id === task.id ? { ...t, status: value } : t)))
    set(next)
    try {
      await api('PATCH', `/api/tasks/${task.id}`, { status: next })
    } catch (err) {
      set(task.status)
      toast.error(err)
    }
  }

  async function changeMilestoneStatus(milestone: Milestone, next: Milestone['status']) {
    const set = (value: Milestone['status']) => setMilestones((all) => all.map((m) => (m.id === milestone.id ? { ...m, status: value } : m)))
    set(next)
    try {
      await api('PATCH', `/api/milestones/${milestone.id}`, { status: next })
    } catch (err) {
      set(milestone.status)
      toast.error(err)
    }
  }

  async function deleteMilestone() {
    const id = toDelete!.id
    await api('DELETE', `/api/milestones/${id}`)
    setMilestones((all) => all.filter((m) => m.id !== id))
    setTasks((all) => all.map((t) => (t.milestone_id === id ? { ...t, milestone_id: null } : t)))
    setToDelete(null)
  }

  const groups: Array<{ id: string; milestone: Milestone | null }> = milestones.map((m) => ({ id: m.id, milestone: m }))
  if (tasks.some((t) => !t.milestone_id) || addingTo === NO_MILESTONE) groups.push({ id: NO_MILESTONE, milestone: null })

  return (
    <Card>
      <CardHeader
        title="Tasks"
        action={
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={() => setAddingMilestone(true)}><Flag className="h-3.5 w-3.5" aria-hidden />Milestone</Button>
            <Button size="sm" onClick={() => setAddingTo(NO_MILESTONE)}><Plus className="h-4 w-4" aria-hidden />Task</Button>
          </div>
        }
      />

      {tasks.length > 0 && (
        <div className="grid grid-cols-3 gap-2 px-4 pb-3 sm:flex sm:px-5">
          <Select aria-label="Filter by assignee" value={assignee} onChange={(e) => setAssignee(e.target.value)} className="pl-2.5 pr-7 sm:w-40">
            <option value="">Everyone</option>
            {assignable.map((p) => <option key={p.id} value={p.id}>{p.id === me ? 'Me' : p.name}</option>)}
          </Select>
          <Select aria-label="Filter by priority" value={priority} onChange={(e) => setPriority(e.target.value)} className="pl-2.5 pr-7 sm:w-36">
            <option value="">Priority</option>
            {Object.entries(PRIORITY).map(([key, meta]) => <option key={key} value={key}>{meta.label}</option>)}
          </Select>
          <Select aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value)} className="pl-2.5 pr-7 sm:w-36">
            <option value="">Status</option>
            {Object.entries(TASK_STATUS).map(([key, meta]) => <option key={key} value={key}>{meta.label}</option>)}
          </Select>
          {filtering && (
            <Button variant="ghost" className="col-span-3" onClick={() => { setAssignee(''); setPriority(''); setStatus('') }}>Clear</Button>
          )}
        </div>
      )}

      {addingMilestone && (
        <MilestoneForm
          projectId={projectId}
          onCancel={() => setAddingMilestone(false)}
          onAdded={(m) => { setMilestones((all) => [...all, m]); setAddingMilestone(false) }}
        />
      )}

      {groups.length === 0 && !addingMilestone && (
        <EmptyState icon={<ListChecks className="h-5 w-5" />} title="Nothing planned yet">
          Add a milestone for each big step, then break it into tasks.
        </EmptyState>
      )}

      <div className="divide-y divide-gray-100 border-t border-gray-100">
        {groups.map(({ id, milestone }) => {
          const inGroup = (t: Task) => (t.milestone_id ?? NO_MILESTONE) === id
          const all = tasks.filter((t) => inGroup(t) && t.status !== 'cancelled')
          const done = all.filter((t) => t.status === 'done').length
          const shown = visible.filter(inGroup)
          const open = !closed[id]
          if (filtering && !shown.length && addingTo !== id) return null

          return (
            <div key={id} className="py-2">
              <div className="flex items-center gap-1.5 px-2 sm:px-3">
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => setClosed((c) => ({ ...c, [id]: open }))}
                  className="flex min-w-0 flex-1 items-center gap-2 rounded-lg px-1.5 py-2 text-left transition hover:bg-gray-50"
                >
                  <ChevronRight aria-hidden className={cn('h-4 w-4 shrink-0 text-gray-500 transition-transform', open && 'rotate-90')} />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-gray-900">{milestone?.title ?? 'No milestone'}</span>
                    <span className="mt-0.5 flex items-center gap-x-1.5 whitespace-nowrap text-xs text-gray-600">
                      {all.length > 0 && (
                        <span aria-hidden className="hidden h-1.5 w-12 overflow-hidden sm:block rounded-full bg-gray-200">
                          <span className="block h-full origin-left rounded-full bg-green-600 transition-transform duration-300" style={{ transform: `scaleX(${done / all.length})` }} />
                        </span>
                      )}
                      <span>{all.length ? `${done} of ${all.length} done` : 'No tasks'}</span>
                      {milestone?.target_date && <span>· due {formatDay(milestone.target_date)}</span>}
                    </span>
                  </span>
                </button>
                {milestone && (
                  <BadgeSelect
                    label={`Status of ${milestone.title}`}
                    value={milestone.status}
                    options={MILESTONE_STATUS}
                    disabled={!isLeader && milestone.created_by !== me}
                    onChange={(next) => changeMilestoneStatus(milestone, next)}
                  />
                )}
                <Button variant="ghost" size="icon" aria-label={`Add a task to ${milestone?.title ?? 'No milestone'}`} onClick={() => { setAddingTo(id); setClosed((c) => ({ ...c, [id]: false })) }}>
                  <Plus className="h-4 w-4" />
                </Button>
                {milestone && isLeader && (
                  <Button variant="ghost" size="icon" aria-label={`Delete ${milestone.title}`} onClick={() => setToDelete(milestone)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </div>

              {open && (
                <div className="fade-in">
                  {addingTo === id && (
                    <TaskForm
                      projectId={projectId}
                      milestoneId={milestone?.id ?? null}
                      assignable={assignable}
                      onCancel={() => setAddingTo(null)}
                      onAdded={(t) => setTasks((ts) => [...ts, t])}
                    />
                  )}
                  <ul>
                    {shown.map((task) => {
                      const finished = task.status === 'done' || task.status === 'cancelled'
                      const due = task.due_date ? dueInfo(task.due_date) : null
                      const steps = subtasks.filter((s) => s.task_id === task.id)
                      return (
                        <li key={task.id} className="relative flex items-center gap-3 py-2 pl-10 pr-4 transition-colors hover:bg-gray-50 sm:pr-5">
                          <div className="min-w-0 flex-1">
                            {/* The button covers the whole row, so any part of it opens the task. */}
                            <button
                              type="button"
                              onClick={() => onOpenTask(task.id)}
                              className={cn('block max-w-full truncate text-left text-sm after:absolute after:inset-0', finished ? 'text-gray-500 line-through' : 'font-medium text-gray-900')}
                            >
                              {task.title}
                            </button>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-gray-600">
                              {due && <span className={finished ? undefined : DUE_TONE[due.tone]}>{finished ? formatDay(task.due_date!) : due.label}</span>}
                              {task.priority !== 'medium' && !finished && <span>{PRIORITY[task.priority].label} priority</span>}
                              {steps.length > 0 && <span>{steps.filter((s) => s.is_completed).length}/{steps.length} steps</span>}
                            </div>
                          </div>
                          {task.assignee_id
                            ? <Avatar name={nameOf(people, task.assignee_id)} />
                            : <span className="hidden text-xs text-gray-500 sm:inline">Unassigned</span>}
                          <span className="relative z-10 flex w-[6.5rem] justify-end">
                            <BadgeSelect
                              label={`Status of ${task.title}`}
                              value={task.status}
                              options={TASK_STATUS}
                              disabled={!isLeader && task.created_by !== me && task.assignee_id !== me}
                              onChange={(next) => changeTaskStatus(task, next)}
                            />
                          </span>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              )}
            </div>
          )
        })}
        {filtering && visible.length === 0 && <p className="px-5 py-8 text-center text-sm text-gray-600">No tasks match these filters.</p>}
      </div>

      <ConfirmDialog open={!!toDelete} title={`Delete "${toDelete?.title ?? ''}"?`} confirmLabel="Delete milestone" onConfirm={deleteMilestone} onClose={() => setToDelete(null)}>
        Its tasks are kept and move to &ldquo;No milestone&rdquo;.
      </ConfirmDialog>
    </Card>
  )
}

function MilestoneForm({ projectId, onAdded, onCancel }: { projectId: string; onAdded: (m: Milestone) => void; onCancel: () => void }) {
  const toast = useToast()
  const [title, setTitle] = useState('')
  const [date, setDate] = useState('')
  const [saving, setSaving] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      const { milestone } = await api<{ milestone: Milestone }>('POST', '/api/milestones', { projectId, title: title.trim(), target_date: date || null })
      onAdded(milestone)
    } catch (err) {
      toast.error(err)
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="fade-in mx-4 mb-4 grid gap-3 rounded-xl bg-gray-50 p-4 sm:mx-5 sm:grid-cols-[1fr_10rem]">
      <Field label="Milestone"><Input autoFocus required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Homepage launch" /></Field>
      <Field label="Due date"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
      <div className="flex justify-end gap-2 sm:col-span-2">
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
        <Button type="submit" loading={saving} disabled={!title.trim()}>Add milestone</Button>
      </div>
    </form>
  )
}

function TaskForm({ projectId, milestoneId, assignable, onAdded, onCancel }: {
  projectId: string; milestoneId: string | null; assignable: Person[]; onAdded: (t: Task) => void; onCancel: () => void
}) {
  const toast = useToast()
  const [title, setTitle] = useState('')
  const [assigneeId, setAssigneeId] = useState('')
  const [due, setDue] = useState('')
  const [priority, setPriority] = useState<TaskPriority>('medium')
  const [saving, setSaving] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      const { task } = await api<{ task: Task }>('POST', '/api/tasks', { projectId, milestoneId, title: title.trim(), assigneeId: assigneeId || null, due_date: due || null, priority })
      onAdded(task)
      setTitle('') // stay open, because tasks are usually added several at a time
    } catch (err) {
      toast.error(err)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="fade-in mx-4 my-2 grid grid-cols-2 gap-3 rounded-xl bg-gray-50 p-4 sm:mx-5 sm:grid-cols-3">
      <div className="col-span-2 sm:col-span-3"><Field label="Task"><Input autoFocus required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="What needs doing?" /></Field></div>
      <div className="col-span-2 sm:col-span-1">
        <Field label="Assignee">
          <Select value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)}>
            <option value="">Unassigned</option>
            {assignable.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
        </Field>
      </div>
      <Field label="Due date"><Input type="date" value={due} onChange={(e) => setDue(e.target.value)} /></Field>
      <Field label="Priority">
        <Select value={priority} onChange={(e) => setPriority(e.target.value as TaskPriority)}>
          {Object.entries(PRIORITY).map(([key, meta]) => <option key={key} value={key}>{meta.label}</option>)}
        </Select>
      </Field>
      <div className="col-span-2 flex justify-end gap-2 sm:col-span-3">
        <Button variant="ghost" onClick={onCancel}>Done</Button>
        <Button type="submit" loading={saving} disabled={!title.trim()}>Add task</Button>
      </div>
    </form>
  )
}
