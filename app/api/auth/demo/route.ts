import { NextRequest, NextResponse } from 'next/server'
import { DEMO_COOKIE } from '@/lib/demo'

export async function GET(req: NextRequest) {
  const dashboardUrl = new URL('/dashboard', req.url)
  const res = NextResponse.redirect(dashboardUrl)
  res.cookies.set(DEMO_COOKIE, '1', {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24, // 1 day
  })
  return res
}
