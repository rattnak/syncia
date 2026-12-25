import { redirect } from 'next/navigation'
import DashboardShell from '@/components/DashboardShell'
import { isDemo } from '@/lib/demo'
import { createClient } from '@/lib/supabase/server'

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()

  return (
    <DashboardShell email={user.email ?? ''} isSupervisor={profile?.role === 'supervisor' || profile?.role === 'admin'} isDemo={await isDemo()}>
      {children}
    </DashboardShell>
  )
}
