'use client'

import { MessageSquareText, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState, type Dispatch, type FormEvent, type SetStateAction } from 'react'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardHeader, EmptyState } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/ui/dialog'
import { Field, Input, Select, Textarea } from '@/components/ui/field'
import { TimeAgo } from '@/components/ui/time-ago'
import { useToast } from '@/components/ui/toast'
import { api } from '@/lib/fetcher'
import { LOG_STATUS } from '@/lib/status'
import { cn } from '@/lib/utils'
import type { ProgressLog, ProgressStatus } from '@/types/database'
import { nameOf, type People } from './types'

interface Props {
  projectId: string
  me: string
  people: People
  logs: ProgressLog[]
  setLogs: Dispatch<SetStateAction<ProgressLog[]>>
}

export default function Updates({ projectId, me, people, logs, setLogs }: Props) {
  const [filter, setFilter] = useState<ProgressStatus | 'all'>('all')
  const [writing, setWriting] = useState(false)
  const [editing, setEditing] = useState<string | null>(null)
  const [toDelete, setToDelete] = useState<ProgressLog | null>(null)
  const shown = filter === 'all' ? logs : logs.filter((l) => l.status === filter)

  return (
    <Card>
      <CardHeader
        title="Progress updates"
        description="Say what you are working on, or what is in the way."
        action={!writing && <Button size="sm" onClick={() => setWriting(true)}><Plus className="h-4 w-4" aria-hidden />Update</Button>}
      />

      {writing && (
        <UpdateForm
          submitLabel="Post update"
          onCancel={() => setWriting(false)}
          onSubmit={async (values) => {
            const { log } = await api<{ log: ProgressLog }>('POST', '/api/progress-logs', { projectId, ...values })
            setLogs((all) => [log, ...all])
            setWriting(false)
          }}
        />
      )}

      {logs.length > 0 && (
        <div className="flex gap-1 overflow-x-auto px-4 pb-3 sm:px-5" role="group" aria-label="Filter updates">
          {(['all', 'in_progress', 'done', 'not_started'] as const).map((key) => {
            const count = key === 'all' ? logs.length : logs.filter((l) => l.status === key).length
            return (
              <button
                key={key}
                type="button"
                aria-pressed={filter === key}
                onClick={() => setFilter(key)}
                className={cn('h-8 shrink-0 rounded-full px-3 text-[13px] font-medium transition-colors', filter === key ? 'bg-gray-900 text-white' : 'text-gray-600 hover:bg-gray-100')}
              >
                {key === 'all' ? 'All' : LOG_STATUS[key].label} {count}
              </button>
            )
          })}
        </div>
      )}

      {shown.length === 0 ? (
        !writing && (
          <EmptyState icon={<MessageSquareText className="h-5 w-5" />} title={logs.length ? 'No updates with this status' : 'No updates yet'}>
            {!logs.length && 'Post the first one so your team knows where things stand.'}
          </EmptyState>
        )
      ) : (
        <ul className="divide-y divide-gray-100 border-t border-gray-100">
          {shown.map((log) => editing === log.id ? (
            <li key={log.id} className="pt-4">
              <UpdateForm
                initial={log}
                submitLabel="Save"
                onCancel={() => setEditing(null)}
                onSubmit={async (values) => {
                  const { log: saved } = await api<{ log: ProgressLog }>('PATCH', `/api/progress-logs/${log.id}`, values)
                  setLogs((all) => all.map((l) => (l.id === saved.id ? saved : l)))
                  setEditing(null)
                }}
              />
            </li>
          ) : (
            <li key={log.id} className="fade-in flex gap-3 px-4 py-4 sm:px-5">
              <Avatar name={nameOf(people, log.user_id)} className="mt-0.5" />
              <div className="min-w-0 flex-1">
                <p className="text-xs text-gray-600"><span className="font-medium text-gray-900">{nameOf(people, log.user_id)}</span> · <TimeAgo iso={log.created_at} /></p>
                <div className="mt-0.5 flex flex-wrap items-center gap-2">
                  <p className="text-sm font-medium text-gray-900">{log.title}</p>
                  <Badge tone={LOG_STATUS[log.status].tone}>{LOG_STATUS[log.status].label}</Badge>
                </div>
                {log.description && <p className="mt-1 whitespace-pre-wrap break-words text-sm text-gray-700">{log.description}</p>}
              </div>
              {log.user_id === me && (
                <div className="flex shrink-0">
                  <Button variant="ghost" size="icon" aria-label={`Edit ${log.title}`} onClick={() => setEditing(log.id)}><Pencil className="h-3.5 w-3.5" /></Button>
                  <Button variant="ghost" size="icon" aria-label={`Delete ${log.title}`} onClick={() => setToDelete(log)}><Trash2 className="h-3.5 w-3.5" /></Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog
        open={!!toDelete}
        title="Delete this update?"
        confirmLabel="Delete update"
        onConfirm={async () => {
          await api('DELETE', `/api/progress-logs/${toDelete!.id}`)
          setLogs((all) => all.filter((l) => l.id !== toDelete!.id))
          setToDelete(null)
        }}
        onClose={() => setToDelete(null)}
      >
        &ldquo;{toDelete?.title}&rdquo; will be gone for everyone.
      </ConfirmDialog>
    </Card>
  )
}

type Values = { title: string; description: string | null; status: ProgressStatus }

function UpdateForm({ initial, submitLabel, onSubmit, onCancel }: {
  initial?: ProgressLog; submitLabel: string; onSubmit: (values: Values) => Promise<void>; onCancel: () => void
}) {
  const toast = useToast()
  const [title, setTitle] = useState(initial?.title ?? '')
  const [description, setDescription] = useState(initial?.description ?? '')
  const [status, setStatus] = useState<ProgressStatus>(initial?.status ?? 'in_progress')
  const [saving, setSaving] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      await onSubmit({ title: title.trim(), description: description.trim() || null, status })
    } catch (err) {
      toast.error(err)
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="fade-in mx-4 mb-4 grid gap-3 rounded-xl bg-gray-50 p-4 sm:mx-5 sm:grid-cols-[1fr_9rem]">
      <Field label="What are you working on?"><Input autoFocus required value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
      <Field label="Status">
        <Select value={status} onChange={(e) => setStatus(e.target.value as ProgressStatus)}>
          {Object.entries(LOG_STATUS).map(([key, meta]) => <option key={key} value={key}>{meta.label}</option>)}
        </Select>
      </Field>
      <div className="sm:col-span-2"><Field label="Details (optional)"><Textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Blockers or next steps" /></Field></div>
      <div className="flex justify-end gap-2 sm:col-span-2">
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
        <Button type="submit" loading={saving} disabled={!title.trim()}>{submitLabel}</Button>
      </div>
    </form>
  )
}
