import { cookies } from 'next/headers'

export const DEMO_COOKIE = 'syncia-demo'

type CookieReader = { get(name: string): { value: string } | undefined }

/**
 * True when this request should see mock data: either the whole deployment runs
 * in demo mode (DEMO_MODE=true) or the visitor chose "Preview in demo mode".
 *
 * Always use this instead of reading DEMO_MODE directly. Demo visitors are
 * anonymous, so anything that costs money or touches real data must check it.
 */
export async function isDemo(cookieStore?: CookieReader): Promise<boolean> {
  if (process.env.DEMO_MODE === 'true') return true
  const store = cookieStore ?? (await cookies())
  return store.get(DEMO_COOKIE)?.value === '1'
}
