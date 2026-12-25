'use client'

import { Check, Trash2, X } from 'lucide-react'
import { useEffect, useState, type Dispatch, type FormEvent, type SetStateAction } from 'react'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/card'
import { ConfirmDialog, SidePanel } from '@/components/ui/dialog'
import { Field, Input, Select, Textarea } from '@/components/ui/field'
import { TimeAgo } from '@/components/ui/time-ago'
import { useToast } from '@/components/ui/toast'
import { api } from '@/lib/fetcher'
import { PRIORITY, TASK_STATUS } from '@/lib/status'
import { cn } from '@/lib/utils'
import type { Milestone, Subtask, Task, TaskPriority, TaskStatus } from '@/types/database'
import type { Person } from './types'

interface Props {
  task: Task
  open: boolean
  me: string
  isLeader: boolean
  milestones: Milestone[]
  subtasks: Subtask[]
  setSubtasks: Dispatch<SetStateAction<Subtask[]>>
  assignable: Person[]
  onClose: () => void
  onSaved: (task: Task) => void
  onDeleted: (id: string) => void
}

/** Give this a key of the task id, so the form starts fresh for each task. */
export default function TaskPanel({ task, open, me, isLeader, milestones, subtasks, setSubtasks, assignable, onClose, onSaved, onDeleted }: Props) {
  const toast = useToast()
  const initial = {
    title: task.title,
    description: task.description ?? '',
    status: task.status,
    priority: task.priority,
    assigneeId: task.assignee_id ?? '',
    due_date: task.due_date ?? '',
    milestoneId: task.milestone_id ?? '',
  }
  const [form, setForm] = useState(initial)
  const [saving, setSaving] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }))

  const canEdit = isLeader || task.created_by === me
  const canChangeStatus = canEdit || task.assignee_id === me
  const changed = JSON.stringify(form) !== JSON.stringify(initial)

  async function save(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      const { task: saved } = await api<{ task: Task }>('PATCH', `/api/tasks/${task.id}`, {
        ...form,
        description: form.description || null,
        assigneeId: form.assigneeId || null,
        due_date: form.due_date || null,
        milestoneId: form.milestoneId || null,
      })
      onSaved(saved)
      toast.success('Task saved')
      onClose()
    } catch (err) {
      toast.error(err)
    } finally {
      setSaving(false)
    }
  }

  return (
    <SidePanel
      open={open}
      title="Task"
      onClose={onClose}
      footer={canChangeStatus && (
        <>
          {canEdit && (
            <Button variant="dangerGhost" size="icon" aria-label="Delete task" onClick={() => setConfirmDelete(true)}><Trash2 className="h-4 w-4" /></Button>
          )}
          <Button type="submit" form="task-form" className="ml-auto" loading={saving} disabled={!changed || !form.title.trim()}>Save changes</Button>
        </>
      )}
    >
      <form id="task-form" onSubmit={save} className="grid grid-cols-2 gap-4">
        <div className="col-span-2"><Field label="Title"><Input required disabled={!canEdit} value={form.title} onChange={(e) => set({ title: e.target.value })} /></Field></div>
        <Field label="Status">
          <Select disabled={!canChangeStatus} value={form.status} onChange={(e) => set({ status: e.target.value as TaskStatus })}>
            {Object.entries(TASK_STATUS).map(([key, meta]) => <option key={key} value={key}>{meta.label}</option>)}
          </Select>
        </Field>
        <Field label="Priority">
          <Select disabled={!canEdit} value={form.priority} onChange={(e) => set({ priority: e.target.value as TaskPriority })}>
            {Object.entries(PRIORITY).map(([key, meta]) => <option key={key} value={key}>{meta.label}</option>)}
          </Select>
        </Field>
        <Field label="Assignee">
          <Select disabled={!canEdit} value={form.assigneeId} onChange={(e) => set({ assigneeId: e.target.value })}>
            <option value="">Unassigned</option>
            {assignable.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
        </Field>
        <Field label="Due date"><Input type="date" disabled={!canEdit} value={form.due_date} onChange={(e) => set({ due_date: e.target.value })} /></Field>
        <div className="col-span-2">
          <Field label="Milestone">
            <Select disabled={!canEdit} value={form.milestoneId} onChange={(e) => set({ milestoneId: e.target.value })}>
              <option value="">No milestone</option>
              {milestones.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}
            </Select>
          </Field>
        </div>
        <div className="col-span-2">
          <Field label="Description"><Textarea disabled={!canEdit} value={form.description} onChange={(e) => set({ description: e.target.value })} placeholder={canEdit ? 'Details, context or blockers' : ''} /></Field>
        </div>
      </form>

      <Steps taskId={task.id} subtasks={subtasks} setSubtasks={setSubtasks} />
      <Comments taskId={task.id} me={me} />

      <ConfirmDialog
        open={confirmDelete}
        title={`Delete "${task.title}"?`}
        confirmLabel="Delete task"
        onConfirm={async () => { await api('DELETE', `/api/tasks/${task.id}`); onDeleted(task.id) }}
        onClose={() => setConfirmDelete(false)}
      >
        Its steps and comments are deleted too. This cannot be undone.
      </ConfirmDialog>
    </SidePanel>
  )
}

function Steps({ taskId, subtasks, setSubtasks }: { taskId: string; subtasks: Subtask[]; setSubtasks: Dispatch<SetStateAction<Subtask[]>> }) {
  const toast = useToast()
  const [title, setTitle] = useState('')
  const [adding, setAdding] = useState(false)
  const done = subtasks.filter((s) => s.is_completed).length

  async function add(e: FormEvent) {
    e.preventDefault()
    setAdding(true)
    try {
      const { subtask } = await api<{ subtask: Subtask }>('POST', `/api/tasks/${taskId}/subtasks`, { title: title.trim() })
      setSubtasks((all) => [...all, subtask])
      setTitle('')
    } catch (err) {
      toast.error(err)
    } finally {
      setAdding(false)
    }
  }

  async function toggle(sub: Subtask) {
    const set = (value: boolean) => setSubtasks((all) => all.map((s) => (s.id === sub.id ? { ...s, is_completed: value } : s)))
    set(!sub.is_completed)
    try {
      await api('PATCH', `/api/tasks/${taskId}/subtasks/${sub.id}`, { is_completed: !sub.is_completed })
    } catch (err) {
      set(sub.is_completed)
      toast.error(err)
    }
  }

  async function remove(sub: Subtask) {
    try {
      await api('DELETE', `/api/tasks/${taskId}/subtasks/${sub.id}`)
      setSubtasks((all) => all.filter((s) => s.id !== sub.id))
    } catch (err) {
      toast.error(err)
    }
  }

  return (
    <section className="mt-7">
      <h3 className="text-[13px] font-medium text-gray-700">Steps{subtasks.length > 0 && <span className="font-normal text-gray-500"> · {done} of {subtasks.length} done</span>}</h3>
      <ul className="mt-1.5">
        {subtasks.map((sub) => (
          <li key={sub.id} className="flex items-center gap-1">
            <button type="button" role="checkbox" aria-checked={sub.is_completed} onClick={() => toggle(sub)} className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg py-1.5 text-left text-sm">
              <span className={cn('flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-md border transition-colors', sub.is_completed ? 'border-green-600 bg-green-600 text-white' : 'border-gray-400 bg-white')}>
                {sub.is_completed && <Check className="h-3 w-3" strokeWidth={3} aria-hidden />}
              </span>
              <span className={sub.is_completed ? 'text-gray-500 line-through' : 'text-gray-900'}>{sub.title}</span>
            </button>
            <Button variant="ghost" size="icon" aria-label={`Delete step ${sub.title}`} onClick={() => remove(sub)}><X className="h-3.5 w-3.5" /></Button>
          </li>
        ))}
      </ul>
      <form onSubmit={add} className="mt-1.5 flex gap-2">
        <Input aria-label="New step" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Add a step" />
        <Button type="submit" variant="secondary" loading={adding} disabled={!title.trim()}>Add</Button>
      </form>
    </section>
  )
}

interface Comment {
  id: string
  user_id: string
  body: string
  created_at: string
  author: { full_name: string | null; email: string } | null
}

function Comments({ taskId, me }: { taskId: string; me: string }) {
  const toast = useToast()
  const [comments, setComments] = useState<Comment[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [body, setBody] = useState('')
  const [posting, setPosting] = useState(false)

  useEffect(() => {
    let current = true
    api<{ comments: Comment[] }>('GET', `/api/tasks/${taskId}/comments`)
      .then((d) => { if (current) setComments(d.comments) })
      .catch(() => { if (current) setFailed(true) })
    return () => { current = false }
  }, [taskId])

  async function post(e: FormEvent) {
    e.preventDefault()
    setPosting(true)
    try {
      const { comment } = await api<{ comment: Comment }>('POST', `/api/tasks/${taskId}/comments`, { body: body.trim() })
      setComments((all) => [...(all ?? []), comment])
      setBody('')
    } catch (err) {
      toast.error(err)
    } finally {
      setPosting(false)
    }
  }

  async function remove(id: string) {
    try {
      await api('DELETE', `/api/tasks/${taskId}/comments/${id}`)
      setComments((all) => (all ?? []).filter((c) => c.id !== id))
    } catch (err) {
      toast.error(err)
    }
  }

  return (
    <section className="mt-7">
      <h3 className="text-[13px] font-medium text-gray-700">Comments</h3>
      {failed && <p className="mt-2 text-sm text-red-700">Comments could not be loaded. Close and reopen the task to try again.</p>}
      {!comments && !failed && <Skeleton className="mt-2 h-12" />}
      <ul className="mt-2 space-y-3">
        {comments?.map((c) => {
          const name = c.author?.full_name ?? c.author?.email ?? 'Someone'
          return (
            <li key={c.id} className="fade-in flex gap-2.5">
              <Avatar name={name} />
              <div className="min-w-0 flex-1">
                <p className="text-xs text-gray-600"><span className="font-medium text-gray-900">{name}</span> · <TimeAgo iso={c.created_at} /></p>
                <p className="whitespace-pre-wrap break-words text-sm text-gray-800">{c.body}</p>
              </div>
              {c.user_id === me && <Button variant="ghost" size="icon" aria-label="Delete comment" onClick={() => remove(c.id)}><X className="h-3.5 w-3.5" /></Button>}
            </li>
          )
        })}
      </ul>
      <form onSubmit={post} className="mt-3 flex gap-2">
        <Input aria-label="New comment" value={body} onChange={(e) => setBody(e.target.value)} placeholder="Write a comment" />
        <Button type="submit" variant="secondary" loading={posting} disabled={!body.trim()}>Post</Button>
      </form>
    </section>
  )
}
