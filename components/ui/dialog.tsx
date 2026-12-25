'use client'

import { X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { errorMessage } from '@/lib/fetcher'
import { Button } from './button'

// The browser's own dialog traps focus, closes on Esc and returns focus.
// React passes "close" up from a nested dialog, so each one checks the target.
function useDialog(open: boolean) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    if (open && !dialog?.open) dialog?.showModal()
    if (!open && dialog?.open) dialog.close()
  }, [open])
  return ref
}

interface PanelProps {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
}

/** Slides in from the right. Full width on phones. */
export function SidePanel({ open, title, onClose, children, footer }: PanelProps) {
  const ref = useDialog(open)
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={(e) => { if (e.target === e.currentTarget) onClose() }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose() }}
      className="side-panel fixed inset-y-0 left-auto right-0 m-0 h-dvh max-h-none w-full max-w-none bg-white p-0 shadow-2xl sm:max-w-md"
    >
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between border-b border-gray-200 py-3 pl-5 pr-3">
          <h2 className="text-[15px] font-semibold text-gray-900">{title}</h2>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close"><X className="h-4 w-4" /></Button>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-5">{children}</div>
        {footer && <div className="flex items-center gap-2 border-t border-gray-200 px-5 py-3 pb-[max(.75rem,env(safe-area-inset-bottom))]">{footer}</div>}
      </div>
    </dialog>
  )
}

interface ConfirmProps {
  open: boolean
  title: string
  children: ReactNode
  confirmLabel: string
  confirmDisabled?: boolean
  onConfirm: () => Promise<void>
  onClose: () => void
}

/** Asks before something that is hard to undo. Stays open and explains if it fails. */
export function ConfirmDialog({ open, title, children, confirmLabel, confirmDisabled, onConfirm, onClose }: ConfirmProps) {
  const ref = useDialog(open)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function confirm() {
    setBusy(true)
    setError('')
    try {
      await onConfirm()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={(e) => { if (e.target === e.currentTarget) { setError(''); onClose() } }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose() }}
      className="confirm-dialog m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl bg-white p-0 shadow-2xl"
    >
      <div className="p-5">
        <h2 className="text-base font-semibold text-gray-900">{title}</h2>
        <div className="mt-1.5 text-sm text-gray-600">{children}</div>
        {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant="danger" onClick={confirm} loading={busy} disabled={confirmDisabled}>{confirmLabel}</Button>
        </div>
      </div>
    </dialog>
  )
}
