import { createServerClient } from '@supabase/ssr'
import { getToken } from 'next-auth/jwt'
import { NextResponse, type NextRequest } from 'next/server'
import { isDemo } from '@/lib/demo'

// A signed-in user has two sessions: NextAuth holds the Microsoft token for the
// calendar, and Supabase decides what data they can see. Pages need both.
export async function middleware(request: NextRequest) {
  if (await isDemo(request.cookies)) return NextResponse.next()

  let response = NextResponse.next({ request })
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(list) {
          list.forEach(({ name, value }) => request.cookies.set(name, value))
          response = NextResponse.next({ request })
          list.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
        },
      },
    }
  )

  const [token, { data: { user } }] = await Promise.all([
    getToken({ req: request, secret: process.env.NEXTAUTH_SECRET }),
    supabase.auth.getUser(), // also refreshes an expired session
  ])
  if (token && user) return response

  const login = new URL('/login', request.url)
  login.searchParams.set('callbackUrl', request.nextUrl.pathname)
  if (token) login.searchParams.set('error', 'SessionExpired')
  return NextResponse.redirect(login)
}

export const config = {
  matcher: [
    '/dashboard',
    '/dashboard/:path*',
    '/projects/:path*',
    '/supervisor',
    '/supervisor/:path*',
    '/briefing',
    '/briefing/:path*',
    '/invites/:path*',
  ],
}
