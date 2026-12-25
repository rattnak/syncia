'use client'

import { CalendarDays, ChevronDown, FolderKanban, Heart, LogOut, Users, type LucideIcon } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { signOut } from 'next-auth/react'
import { useEffect, useState } from 'react'
import { HEARTS_CHANGED } from '@/components/AskAI'
import NotificationBell from '@/components/NotificationBell'
import SearchBar from '@/components/SearchBar'
import { Avatar } from '@/components/ui/avatar'
import { buttonClass } from '@/components/ui/button'
import { api } from '@/lib/fetcher'
import { createClient } from '@/lib/supabase/client'
import { useDismiss } from '@/lib/use-dismiss'
import { cn } from '@/lib/utils'

const MORE_CREDITS_URL = `mailto:syncia-support@fhsu.edu?subject=${encodeURIComponent('Request for more AI questions')}&body=${encodeURIComponent('Hi, I would like more daily AI questions for my Syncia account.')}`

export const popoverClass = 'fade-in absolute right-0 top-full z-50 mt-2 rounded-xl border border-gray-200 bg-white shadow-lg'

function Hearts() {
  const [hearts, setHearts] = useState<{ remaining: number; daily_limit: number } | null>(null)
  const [open, setOpen] = useState(false)
  const ref = useDismiss<HTMLDivElement>(open, () => setOpen(false))

  useEffect(() => {
    const load = () => { api<typeof hearts>('GET', '/api/hearts').then(setHearts).catch(() => {}) }
    load()
    window.addEventListener(HEARTS_CHANGED, load)
    return () => window.removeEventListener(HEARTS_CHANGED, load)
  }, [])

  if (!hearts) return null
  const share = Math.min(hearts.remaining / hearts.daily_limit, 1)

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-label={`${hearts.remaining} of ${hearts.daily_limit} AI questions left today`}
        onClick={() => setOpen((v) => !v)}
        className="flex h-9 items-center gap-1.5 rounded-lg px-2 text-[13px] font-medium tabular-nums text-gray-700 transition-colors hover:bg-gray-100"
      >
        <Heart aria-hidden className={cn('h-4 w-4', hearts.remaining ? 'fill-rose-500 text-rose-500' : 'text-gray-400')} />
        {hearts.remaining}
      </button>
      {open && (
        <div className={cn(popoverClass, 'w-64 p-4')}>
          <p className="text-sm font-semibold text-gray-900">{hearts.remaining} AI questions left today</p>
          <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-gray-100" aria-hidden>
            <div className="h-full origin-left rounded-full bg-rose-500" style={{ transform: `scaleX(${share})` }} />
          </div>
          <p className="mt-2.5 text-[13px] text-gray-600">Each question uses one heart. You get {hearts.daily_limit} every day at midnight, Kansas time.</p>
          <a href={MORE_CREDITS_URL} className={buttonClass('secondary', 'sm', 'mt-3 w-full')}>Email a request for more</a>
        </div>
      )}
    </div>
  )
}

function UserMenu({ email, isDemo }: { email: string; isDemo?: boolean }) {
  const [open, setOpen] = useState(false)
  const ref = useDismiss<HTMLDivElement>(open, () => setOpen(false))

  async function leave() {
    if (isDemo) {
      window.location.href = '/api/auth/exit-demo'
      return
    }
    await createClient().auth.signOut({ scope: 'local' })
    await signOut({ callbackUrl: '/login' })
  }

  return (
    <div ref={ref} className="relative">
      <button type="button" aria-label="Account menu" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="flex h-9 items-center gap-1 rounded-lg px-1.5 transition-colors hover:bg-gray-100">
        <Avatar name={email} />
        <ChevronDown className="h-4 w-4 text-gray-500" aria-hidden />
      </button>
      {open && (
        <div className={cn(popoverClass, 'w-56 py-1')}>
          <p className="truncate border-b border-gray-100 px-4 py-2.5 text-[13px] text-gray-600">{email}</p>
          <button type="button" onClick={leave} className="flex w-full items-center gap-2.5 px-4 py-2.5 text-sm text-gray-700 transition-colors hover:bg-gray-50">
            <LogOut className="h-4 w-4 text-gray-500" aria-hidden />
            {isDemo ? 'Exit demo' : 'Sign out'}
          </button>
        </div>
      )}
    </div>
  )
}

const NAV: Array<{ href: string; label: string; icon: LucideIcon; also?: string; supervisorOnly?: boolean }> = [
  { href: '/dashboard', label: 'Projects', icon: FolderKanban, also: '/projects' },
  { href: '/briefing', label: 'Briefing', icon: CalendarDays },
  { href: '/supervisor', label: 'Supervisor', icon: Users, supervisorOnly: true },
]

interface Props {
  email: string
  isSupervisor: boolean
  isDemo?: boolean
  children: React.ReactNode
}

export default function DashboardShell({ email, isSupervisor, isDemo, children }: Props) {
  const pathname = usePathname()
  const items = NAV
    .filter((item) => !item.supervisorOnly || isSupervisor)
    .map((item) => ({ ...item, active: [item.href, item.also].some((p) => p && pathname.startsWith(p)) }))

  return (
    <div className="min-h-dvh">
      {isDemo && (
        <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-[13px] text-amber-900">
          Demo with sample data. Changes are not saved.{' '}
          <a href="/api/auth/exit-demo" className="font-medium underline underline-offset-2">Sign in</a>
        </div>
      )}

      <header className="sticky top-0 z-30 border-b border-gray-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4 sm:px-6">
          <Link href="/dashboard" className="flex shrink-0 items-center gap-2 rounded-lg text-[15px] font-semibold text-gray-900">
            <span aria-hidden className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-600 text-sm font-bold text-white">S</span>
            Syncia
          </Link>
          <nav className="ml-2 hidden items-center gap-0.5 sm:flex" aria-label="Main">
            {items.map(({ href, label, active }) => (
              <Link key={href} href={href} aria-current={active ? 'page' : undefined} className={cn('rounded-lg px-3 py-2 text-sm font-medium transition-colors', active ? 'bg-gray-100 text-gray-900' : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900')}>
                {label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-0.5">
            <div className="mr-2 hidden w-56 md:block"><SearchBar /></div>
            <Hearts />
            <NotificationBell />
            <UserMenu email={email} isDemo={isDemo} />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-28 pt-6 sm:px-6 sm:pb-12 sm:pt-8">{children}</main>

      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 flex border-t border-gray-200 bg-white pb-[env(safe-area-inset-bottom)] sm:hidden">
        {items.map(({ href, label, icon: Icon, active }) => (
          <Link key={href} href={href} aria-current={active ? 'page' : undefined} className={cn('flex flex-1 flex-col items-center gap-1 py-2 text-[11px] font-medium', active ? 'text-blue-700' : 'text-gray-600')}>
            <Icon className="h-5 w-5" aria-hidden />
            {label}
          </Link>
        ))}
      </nav>
    </div>
  )
}
