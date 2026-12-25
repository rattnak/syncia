import Link from 'next/link'
import type { ReactNode } from 'react'
import { buttonClass } from './button'

/** A whole-page message, such as "not found" or "no access". */
export function Message({ icon, title, children, action }: { icon: ReactNode; title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="fade-in mx-auto flex max-w-md flex-col items-center px-4 py-16 text-center">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-gray-100 text-gray-600">{icon}</div>
      <h1 className="text-lg font-semibold text-gray-900">{title}</h1>
      <div className="mb-6 mt-1.5 text-sm text-gray-600">{children}</div>
      {action ?? <Link href="/dashboard" className={buttonClass('secondary')}>Go to projects</Link>}
    </div>
  )
}
