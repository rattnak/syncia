import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

const TONES = {
  gray: 'bg-gray-100 text-gray-700',
  blue: 'bg-blue-50 text-blue-700',
  green: 'bg-green-50 text-green-700',
  amber: 'bg-amber-50 text-amber-800',
  red: 'bg-red-50 text-red-700',
}
export type Tone = keyof typeof TONES

export function Badge({ tone = 'gray', className, children }: { tone?: Tone; className?: string; children: ReactNode }) {
  return (
    <span className={cn('inline-flex h-6 shrink-0 items-center rounded-full px-2 text-xs font-medium', TONES[tone], className)}>
      {children}
    </span>
  )
}

/** A badge that is also the control for changing the value. */
export function BadgeSelect<T extends string>({ value, options, label, onChange, disabled }: {
  value: T
  options: Record<T, { label: string; tone: Tone }>
  label: string
  onChange: (value: T) => void
  disabled?: boolean
}) {
  if (disabled) return <Badge tone={options[value].tone}>{options[value].label}</Badge>
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value as T)}
      className={cn(
        'select-chevron h-6 shrink-0 cursor-pointer appearance-none rounded-full pl-2 pr-6 text-xs font-medium transition-colors hover:brightness-95',
        TONES[options[value].tone]
      )}
    >
      {(Object.keys(options) as T[]).map((key) => <option key={key} value={key}>{options[key].label}</option>)}
    </select>
  )
}
