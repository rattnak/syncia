'use client'

import { ArrowLeft } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import type { ProjectInfo } from '@/components/project/types'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/ui/dialog'
import { Field, Input, Textarea } from '@/components/ui/field'
import { useToast } from '@/components/ui/toast'
import { api } from '@/lib/fetcher'

export default function ProjectSettingsClient({ project, isLeader }: { project: ProjectInfo; isLeader: boolean }) {
  const router = useRouter()
  const toast = useToast()
  const [form, setForm] = useState({ name: project.name, description: project.description ?? '', teamsUrl: project.teams_channel_url ?? '' })
  const [saving, setSaving] = useState(false)
  const [confirming, setConfirming] = useState<'leave' | 'delete' | null>(null)
  const [typedName, setTypedName] = useState('')

  async function save(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      await api('PATCH', `/api/projects/${project.id}`, form)
      toast.success('Settings saved')
      router.refresh()
    } catch (err) {
      toast.error(err)
    } finally {
      setSaving(false)
    }
  }

  async function removeProject(action: 'leave' | 'delete') {
    await api('DELETE', `/api/projects/${project.id}`, { action })
    router.push('/dashboard')
    router.refresh()
  }

  return (
    <div className="mx-auto max-w-xl">
      <Link href={`/projects/${project.id}`} className="inline-flex items-center gap-1.5 rounded text-sm text-gray-600 transition-colors hover:text-gray-900">
        <ArrowLeft className="h-4 w-4" aria-hidden />{project.name}
      </Link>
      <h1 className="mb-5 mt-2 text-2xl font-semibold tracking-tight">Project settings</h1>

      {isLeader && (
        <Card className="mb-5">
          <form onSubmit={save} className="space-y-4 p-5">
            <Field label="Name"><Input required maxLength={80} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
            <Field label="Description"><Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
            <Field label="Teams channel link" hint={'Adds an "Open in Teams" button. In Teams, open the channel menu and choose "Get link to channel".'}>
              <Input type="url" value={form.teamsUrl} onChange={(e) => setForm({ ...form, teamsUrl: e.target.value })} placeholder="https://teams.microsoft.com/l/channel/…" />
            </Field>
            <div className="flex justify-end"><Button type="submit" loading={saving} disabled={!form.name.trim()}>Save changes</Button></div>
          </form>
        </Card>
      )}

      <Card>
        <CardHeader title="Leave or delete" description={isLeader ? undefined : 'Only project leaders can change the other settings.'} />
        <div className="divide-y divide-gray-100 border-t border-gray-100">
          <div className="flex items-center justify-between gap-4 px-4 py-4 sm:px-5">
            <div>
              <p className="text-sm font-medium text-gray-900">Leave this project</p>
              <p className="text-[13px] text-gray-600">You need a new invite to come back.</p>
            </div>
            <Button variant="secondary" onClick={() => setConfirming('leave')}>Leave</Button>
          </div>
          {isLeader && (
            <div className="flex items-center justify-between gap-4 px-4 py-4 sm:px-5">
              <div>
                <p className="text-sm font-medium text-gray-900">Delete this project</p>
                <p className="text-[13px] text-gray-600">Removes everything in it, for everyone.</p>
              </div>
              <Button variant="danger" onClick={() => setConfirming('delete')}>Delete</Button>
            </div>
          )}
        </div>
      </Card>

      <ConfirmDialog open={confirming === 'leave'} title={`Leave ${project.name}?`} confirmLabel="Leave project" onConfirm={() => removeProject('leave')} onClose={() => setConfirming(null)}>
        You lose access to its tasks and updates. What you wrote stays with the team.
      </ConfirmDialog>
      <ConfirmDialog open={confirming === 'delete'} title={`Delete ${project.name}?`} confirmLabel="Delete project" confirmDisabled={typedName !== project.name} onConfirm={() => removeProject('delete')} onClose={() => { setConfirming(null); setTypedName('') }}>
        <p className="mb-3">All milestones, tasks and updates are deleted. This cannot be undone.</p>
        <Field label={`Type "${project.name}" to confirm`}><Input value={typedName} onChange={(e) => setTypedName(e.target.value)} /></Field>
      </ConfirmDialog>
    </div>
  )
}
