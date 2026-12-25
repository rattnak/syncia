'use client'

import { Check, Copy, Mail } from 'lucide-react'
import { useState, type Dispatch, type FormEvent, type SetStateAction } from 'react'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button, buttonClass } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/ui/dialog'
import { Input, Select } from '@/components/ui/field'
import { useToast } from '@/components/ui/toast'
import { api } from '@/lib/fetcher'
import { inviteEmailUrl } from '@/lib/m365-links'
import type { MemberRole } from '@/types/database'
import { nameOf, type Member, type People, type Person } from './types'

export function TeamList({ projectId, me, isLeader, members, setMembers, people, focused }: {
  projectId: string; me: string; isLeader: boolean; people: People; focused: string[]
  members: Member[]; setMembers: Dispatch<SetStateAction<Member[]>>
}) {
  const toast = useToast()
  const [toRemove, setToRemove] = useState<Member | null>(null)
  const memberUrl = (id: string) => `/api/members?projectId=${projectId}&userId=${id}`

  async function changeRole(member: Member, role: MemberRole) {
    const set = (value: MemberRole) => setMembers((all) => all.map((m) => (m.user_id === member.user_id ? { ...m, role: value } : m)))
    set(role)
    try {
      await api('PATCH', memberUrl(member.user_id), { role })
    } catch (err) {
      set(member.role)
      toast.error(err)
    }
  }

  return (
    <Card>
      <CardHeader title="Members" description="A green dot means they are focused on this project now." />
      <ul className="divide-y divide-gray-100 border-t border-gray-100">
        {members.map((m) => {
          const name = nameOf(people, m.user_id)
          const manage = isLeader && m.user_id !== me && m.status === 'active'
          return (
            <li key={m.user_id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
              <span className="relative">
                <Avatar name={name} className="h-9 w-9 text-xs" />
                {focused.includes(m.user_id) && <span title="Focused on this project" className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white bg-green-500" />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-gray-900">{name}{m.user_id === me && <span className="font-normal text-gray-500"> (you)</span>}</p>
                <p className="truncate text-xs text-gray-600">{people[m.user_id]?.email}</p>
              </div>
              {manage ? (
                <>
                  <Select aria-label={`Role of ${name}`} value={m.role} onChange={(e) => changeRole(m, e.target.value as MemberRole)} className="w-28 shrink-0">
                    <option value="member">Member</option>
                    <option value="leader">Leader</option>
                  </Select>
                  <Button variant="dangerGhost" size="sm" onClick={() => setToRemove(m)}>Remove</Button>
                </>
              ) : (
                <Badge>{m.status === 'pending' ? 'Pending' : m.role === 'leader' ? 'Leader' : 'Member'}</Badge>
              )}
            </li>
          )
        })}
      </ul>
      <ConfirmDialog
        open={!!toRemove}
        title={`Remove ${nameOf(people, toRemove?.user_id)}?`}
        confirmLabel="Remove"
        onConfirm={async () => {
          await api('DELETE', memberUrl(toRemove!.user_id))
          setMembers((all) => all.filter((m) => m.user_id !== toRemove!.user_id))
          setToRemove(null)
        }}
        onClose={() => setToRemove(null)}
      >
        They lose access to this project at once. Their tasks and updates stay.
      </ConfirmDialog>
    </Card>
  )
}

export function InviteCard({ projectId, projectName }: { projectId: string; projectName: string }) {
  const toast = useToast()
  const [email, setEmail] = useState('')
  const [sending, setSending] = useState(false)
  const [invites, setInvites] = useState<Array<{ email: string; inviteUrl: string }>>([])
  const [copied, setCopied] = useState('')

  async function submit(e: FormEvent) {
    e.preventDefault()
    setSending(true)
    try {
      const invite = await api<{ email: string; inviteUrl: string }>('POST', '/api/invites', { projectId, email })
      setInvites((all) => [invite, ...all.filter((i) => i.email !== invite.email)])
      setEmail('')
    } catch (err) {
      toast.error(err)
    } finally {
      setSending(false)
    }
  }

  async function copy(url: string) {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(url)
      setTimeout(() => setCopied(''), 2000)
    } catch {
      toast.error(new Error('Your browser blocked copying. Use "Email" instead.'))
    }
  }

  return (
    <Card>
      <CardHeader title="Invite someone" description="Create a link, then send it by email or in Teams." />
      <form onSubmit={submit} className="flex gap-2 px-4 pb-4 sm:px-5">
        <Input type="email" required aria-label="FHSU email address" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@fhsu.edu" />
        <Button type="submit" loading={sending}>Create link</Button>
      </form>
      {invites.length > 0 && (
        <ul className="divide-y divide-gray-100 border-t border-gray-100">
          {invites.map((invite) => (
            <li key={invite.email} className="fade-in px-4 py-3 sm:px-5">
              <p className="truncate text-sm font-medium text-gray-900">{invite.email}</p>
              <div className="mt-2 flex gap-2">
                <a href={inviteEmailUrl(invite.email, projectName, invite.inviteUrl)} className={buttonClass('primary', 'sm')}><Mail className="h-3.5 w-3.5" aria-hidden />Email</a>
                <Button variant="secondary" size="sm" onClick={() => copy(invite.inviteUrl)}>
                  {copied === invite.inviteUrl ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Copy className="h-3.5 w-3.5" aria-hidden />}
                  {copied === invite.inviteUrl ? 'Copied' : 'Copy link'}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

export function SharingCard({ projectId, supervisors, initialSupervisorId }: { projectId: string; supervisors: Person[]; initialSupervisorId: string | null }) {
  const toast = useToast()
  const [supervisorId, setSupervisorId] = useState(initialSupervisorId ?? '')

  async function change(next: string) {
    const previous = supervisorId
    setSupervisorId(next)
    try {
      await api('PATCH', '/api/members/sharing', { projectId, shareWithSupervisor: next !== '', supervisorId: next || null })
      toast.success(next ? 'Your updates are now shared' : 'Sharing is off')
    } catch (err) {
      setSupervisorId(previous)
      toast.error(err)
    }
  }

  return (
    <Card>
      <CardHeader title="Share with a supervisor" description="They can read your progress updates in this project. Only you can turn this on or off." />
      <div className="px-4 pb-4 sm:px-5">
        <Select aria-label="Supervisor who can read my updates" value={supervisorId} onChange={(e) => change(e.target.value)}>
          <option value="">Not shared</option>
          {supervisors.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </Select>
        {supervisors.length === 0 && <p className="mt-2 text-xs text-gray-600">No supervisors have been set up yet.</p>}
      </div>
    </Card>
  )
}
