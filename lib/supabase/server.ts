import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import type { Database } from '@/types/database'
import { DEMO_COOKIE, isDemo } from '@/lib/demo'
import { createDemoClient } from './demo'

export async function createClient() {
  const cookieStore = await cookies()
  if (await isDemo(cookieStore)) {
    return createDemoClient() as unknown as ReturnType<typeof createServerClient<Database>>
  }

  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            )
          } catch {
            // Called from a Server Component, which cannot set cookies. The
            // middleware refreshes the session cookies instead.
          }
        },
      },
    }
  )
}

/**
 * Starts a Supabase session for someone who has just signed in with Microsoft,
 * by exchanging Microsoft's ID token. Every database rule depends on this
 * session. Must run in a route handler, because it sets cookies.
 */
export async function startSupabaseSession(idToken: string, accessToken?: string) {
  const cookieStore = await cookies()
  cookieStore.delete(DEMO_COOKIE)

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (list) => list.forEach(({ name, value, options }) => cookieStore.set(name, value, options)),
      },
    }
  )
  const { error } = await supabase.auth.signInWithIdToken({
    provider: 'azure',
    token: idToken,
    access_token: accessToken,
  })
  return { error }
}
