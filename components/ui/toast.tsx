'use client'

import { AlertCircle, CheckCircle2, X } from 'lucide-react'
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { errorMessage } from '@/lib/fetcher'

type Toast = { id: number; kind: 'success' | 'error'; text: string }
const ToastContext = createContext<{ success: (text: string) => void; error: (err: unknown) => void } | null>(null)
let nextId = 0

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const dismiss = useCallback((id: number) => setToasts((list) => list.filter((t) => t.id !== id)), [])

  const toast = useMemo(() => {
    const show = (kind: Toast['kind'], text: string) => {
      const id = ++nextId
      setToasts((list) => [...list.slice(-2), { id, kind, text }])
      setTimeout(() => dismiss(id), kind === 'error' ? 8000 : 3000)
    }
    return { success: (text: string) => show('success', text), error: (err: unknown) => show('error', errorMessage(err)) }
  }, [dismiss])

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex flex-col items-center gap-2 px-4 sm:bottom-6">
        {toasts.map((t) => (
          <div key={t.id} role={t.kind === 'error' ? 'alert' : 'status'} className="toast pointer-events-auto flex max-w-md items-center gap-2.5 rounded-xl bg-gray-900 py-2.5 pl-3.5 pr-2 text-sm text-white shadow-lg">
            {t.kind === 'error'
              ? <AlertCircle className="h-4 w-4 shrink-0 text-red-400" aria-hidden />
              : <CheckCircle2 className="h-4 w-4 shrink-0 text-green-400" aria-hidden />}
            <span>{t.text}</span>
            <button type="button" aria-label="Dismiss" onClick={() => dismiss(t.id)} className="rounded-md p-1 text-gray-400 transition hover:text-white"><X className="h-3.5 w-3.5" /></button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const toast = useContext(ToastContext)
  if (!toast) throw new Error('useToast needs a ToastProvider')
  return toast
}
