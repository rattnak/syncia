import { cn } from '@/lib/utils'

const COLORS = ['bg-blue-100 text-blue-800', 'bg-emerald-100 text-emerald-800', 'bg-amber-100 text-amber-900', 'bg-violet-100 text-violet-800', 'bg-rose-100 text-rose-800']

export function initials(name: string) {
  const parts = name.split('@')[0].split(/[\s._]+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '?') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase()
}

/** The colour comes from the name, so a person looks the same everywhere. */
export function Avatar({ name, className }: { name: string; className?: string }) {
  const hash = Array.from(name).reduce((sum, ch) => sum + ch.charCodeAt(0), 0)
  return (
    <span title={name} className={cn('inline-flex h-7 w-7 shrink-0 select-none items-center justify-center rounded-full text-[11px] font-semibold', COLORS[hash % COLORS.length], className)}>
      <span aria-hidden>{initials(name)}</span>
      <span className="sr-only">{name}</span>
    </span>
  )
}
