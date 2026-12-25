import { NextRequest, NextResponse } from 'next/server'
import { DEMO_COOKIE } from '@/lib/demo'

export async function GET(req: NextRequest) {
  const loginUrl = new URL('/login', req.url)
  const res = NextResponse.redirect(loginUrl)
  res.cookies.set(DEMO_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  })
  return res
}
