import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import DashboardShell from '@/components/DashboardShell'
import { isDemo } from '@/lib/demo'

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const demo = await isDemo()

  let email = 'c_mong@fhsu.edu'
  if (!demo) {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) redirect('/login')
    email = user.email ?? ''
  }

  return (
    <DashboardShell email={email} isDemo={demo}>
      {children}
    </DashboardShell>
  )
}
