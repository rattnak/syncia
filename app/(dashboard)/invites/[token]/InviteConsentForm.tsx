'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { useToast } from '@/components/ui/toast'
import { api } from '@/lib/fetcher'

export default function InviteConsentForm({ token, projectId }: { token: string; projectId: string }) {
  const router = useRouter()
  const toast = useToast()
  const [sending, setSending] = useState<'accept' | 'decline' | null>(null)

  async function respond(action: 'accept' | 'decline') {
    setSending(action)
    try {
      await api('POST', `/api/invites/${token}`, { action })
      router.push(action === 'accept' ? `/projects/${projectId}` : '/dashboard')
      router.refresh()
    } catch (err) {
      toast.error(err)
      setSending(null)
    }
  }

  return (
    <div className="flex justify-end gap-2">
      <Button variant="secondary" loading={sending === 'decline'} disabled={!!sending} onClick={() => respond('decline')}>Decline</Button>
      <Button loading={sending === 'accept'} disabled={!!sending} onClick={() => respond('accept')}>Join project</Button>
    </div>
  )
}
