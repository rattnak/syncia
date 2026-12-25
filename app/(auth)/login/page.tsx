'use client'

import { signIn } from 'next-auth/react'
import { useSearchParams } from 'next/navigation'
import { Suspense, useState } from 'react'

const errorMessage: Record<string, string> = {
  OAuthSignin:        'Could not start Microsoft sign-in.',
  OAuthCallback:      'Microsoft returned an error during sign-in.',
  OAuthCreateAccount: 'Could not create your account.',
  Callback:           'Sign-in callback failed.',
  AccessDenied:       'Please sign in with an @fhsu.edu Microsoft account.',
  Verification:       'Verification failed.',
  SupabaseSession:    'Microsoft signed you in, but Syncia could not open your account. Please try again or tell your project leader.',
  SessionExpired:     'Your session has expired. Please sign in again.',
  Default:            'An unexpected error occurred during sign-in.',
}

function LoginForm() {
  const searchParams = useSearchParams()
  const error = searchParams.get('error')
  const [loading, setLoading] = useState(false)

  // Only follow paths on this site, never a full address from the URL bar.
  const requested = searchParams.get('callbackUrl') ?? ''
  const callbackUrl = /^\/(?![/\\])/.test(requested) ? requested : '/dashboard'

  async function handleSignIn() {
    setLoading(true)
    try {
      await signIn('azure-ad', { callbackUrl })
    } catch {
      setLoading(false)
    }
  }

  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="fade-in w-full max-w-sm">
        <div className="mb-8 text-center">
          <span aria-hidden className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600 text-xl font-bold text-white">S</span>
          <h1 className="mt-4 text-2xl font-semibold tracking-tight">Sign in to Syncia</h1>
          <p className="mt-1.5 text-sm text-gray-600">Tasks, updates and progress for FHSU project teams.</p>
        </div>

        {error && (
          <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {errorMessage[error] ?? errorMessage.Default}
          </p>
        )}

        <button
          type="button"
          onClick={handleSignIn}
          disabled={loading}
          className="flex h-11 w-full items-center justify-center gap-3 rounded-lg border border-gray-300 bg-white text-[15px] font-medium text-gray-800 shadow-sm transition hover:bg-gray-50 active:scale-[.99] disabled:opacity-60"
        >
          <MicrosoftIcon />
          {loading ? 'Opening Microsoft…' : 'Sign in with Microsoft'}
        </button>
        <p className="mt-3 text-center text-[13px] text-gray-600">Use your @fhsu.edu account.</p>

        <p className="mt-8 text-center text-sm text-gray-600">
          Just looking? <a href="/api/auth/demo" className="font-medium text-blue-700 underline-offset-2 hover:underline">Try the demo</a>
        </p>
      </div>
    </main>
  )
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  )
}

function MicrosoftIcon() {
  return (
    <svg aria-hidden width="18" height="18" viewBox="0 0 21 21" xmlns="http://www.w3.org/2000/svg">
      <rect x="1" y="1" width="9" height="9" fill="#f25022" />
      <rect x="11" y="1" width="9" height="9" fill="#7fba00" />
      <rect x="1" y="11" width="9" height="9" fill="#00a4ef" />
      <rect x="11" y="11" width="9" height="9" fill="#ffb900" />
    </svg>
  )
}
