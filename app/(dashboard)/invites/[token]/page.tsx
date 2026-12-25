import { CircleCheck, Clock, MailX } from 'lucide-react'
import { redirect } from 'next/navigation'
import { Card } from '@/components/ui/card'
import { Message } from '@/components/ui/message'
import { createClient } from '@/lib/supabase/server'
import InviteConsentForm from './InviteConsentForm'

const GOOD_TO_KNOW = [
  'Your teammates see your progress updates and which projects you are focused on.',
  'Supervisors see your updates only if you turn on sharing.',
  'When someone asks the AI a question, tasks and updates from this project are sent to Anthropic to answer it.',
  'You can leave at any time.',
]

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  // Invites are visible only to the person they were sent to.
  const { data: invite } = await supabase.from('invites').select('status, expires_at, project_id').eq('token', token).single()
  if (!invite) {
    return (
      <Message icon={<MailX className="h-5 w-5" />} title="Invite not found">
        You are signed in as {user.email}. If the invite went to a different address, sign in with that account.
      </Message>
    )
  }
  if (invite.status !== 'pending') {
    return <Message icon={<CircleCheck className="h-5 w-5" />} title={`Invite already ${invite.status}`}>This link has been used.</Message>
  }
  if (new Date(invite.expires_at) < new Date()) {
    return <Message icon={<Clock className="h-5 w-5" />} title="This invite has expired">Invites last 7 days. Ask the project leader for a new one.</Message>
  }

  const { data: project } = await supabase.from('projects').select('name, description').eq('id', invite.project_id).single()

  return (
    <div className="mx-auto max-w-md sm:pt-8">
      <Card className="p-6">
        <p className="text-sm text-gray-600">You are invited to join</p>
        <h1 className="mt-0.5 text-xl font-semibold tracking-tight">{project?.name ?? 'a project'}</h1>
        {project?.description && <p className="mt-1.5 text-sm text-gray-600">{project.description}</p>}
        <h2 className="mb-2 mt-6 text-sm font-medium">Good to know</h2>
        <ul className="mb-6 list-disc space-y-1.5 pl-4 text-sm text-gray-700 marker:text-gray-400">
          {GOOD_TO_KNOW.map((item) => <li key={item}>{item}</li>)}
        </ul>
        <InviteConsentForm token={token} projectId={invite.project_id} />
      </Card>
    </div>
  )
}
