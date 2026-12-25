import type { NextAuthOptions } from 'next-auth'
import { getToken, type JWT } from 'next-auth/jwt'
import type { NextRequest } from 'next/server'
import AzureADProvider from 'next-auth/providers/azure-ad'
import { startSupabaseSession } from '@/lib/supabase/server'

// Read-only calendar access is all that Syncia asks Microsoft for.
const MICROSOFT_SCOPES = 'openid profile email offline_access Calendars.Read'

async function refreshAccessToken(token: JWT): Promise<JWT> {
  try {
    const url = `https://login.microsoftonline.com/${process.env.AZURE_AD_TENANT_ID}/oauth2/v2.0/token`
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: process.env.AZURE_AD_CLIENT_ID!,
        client_secret: process.env.AZURE_AD_CLIENT_SECRET!,
        grant_type: 'refresh_token',
        refresh_token: token.refreshToken as string,
        scope: MICROSOFT_SCOPES,
      }),
    })

    const refreshed = await res.json()
    if (!res.ok) throw refreshed

    return {
      ...token,
      error: undefined,
      accessToken: refreshed.access_token,
      refreshToken: refreshed.refresh_token ?? token.refreshToken,
      expiresAt: Math.floor(Date.now() / 1000) + (refreshed.expires_in as number),
    }
  } catch {
    return { ...token, error: 'RefreshAccessTokenError' }
  }
}

async function withFreshAccessToken(token: JWT): Promise<JWT> {
  const stillValid = !token.expiresAt || Date.now() / 1000 < token.expiresAt - 60
  return stillValid ? token : refreshAccessToken(token)
}

/**
 * The user's Microsoft token, for server code only. It is deliberately not part
 * of the session, because the browser can read the session.
 */
export async function getMicrosoftToken(req: NextRequest): Promise<string | null> {
  const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET })
  if (!token) return null
  const fresh = await withFreshAccessToken(token)
  return fresh.error ? null : fresh.accessToken ?? null
}

export const authOptions: NextAuthOptions = {
  providers: [
    AzureADProvider({
      clientId: process.env.AZURE_AD_CLIENT_ID!,
      clientSecret: process.env.AZURE_AD_CLIENT_SECRET!,
      tenantId: process.env.AZURE_AD_TENANT_ID!,
      authorization: {
        params: {
          scope: MICROSOFT_SCOPES,
        },
      },
    }),
  ],
  callbacks: {
    async signIn({ account, profile }) {
      const p = profile as { email?: string; preferred_username?: string; upn?: string } | undefined
      const email = (p?.email ?? p?.preferred_username ?? p?.upn ?? '').toLowerCase()
      if (!email.endsWith('@fhsu.edu')) {
        console.warn('[auth] sign-in rejected: not an @fhsu.edu address')
        return false
      }

      const failed = `${process.env.NEXTAUTH_URL ?? ''}/login?error=SupabaseSession`
      if (!account?.id_token) return failed
      const { error } = await startSupabaseSession(account.id_token, account.access_token)
      if (error) {
        console.error('[auth] Supabase rejected the Microsoft ID token:', error.message)
        return failed
      }
      return true
    },
    async jwt({ token, account, profile }) {
      if (account) {
        token.accessToken = account.access_token
        token.refreshToken = account.refresh_token
        token.expiresAt = account.expires_at
      }
      if (profile) {
        const p = profile as {
          email?: string
          preferred_username?: string
        }
        token.email = p.email ?? p.preferred_username ?? (token.email as string)
      }

      return withFreshAccessToken(token)
    },
    async session({ session, token }) {
      if (session.user && token.sub) {
        session.user.id = token.sub
      }
      return session
    },
  },
  pages: {
    signIn: '/login',
    error: '/login',
  },
}
