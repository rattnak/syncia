import 'next-auth'
import 'next-auth/jwt'

declare module 'next-auth' {
  interface Session {
    user: {
      id: string
      name?: string | null
      email?: string | null
      image?: string | null
    }
  }
}

declare module 'next-auth/jwt' {
  interface JWT {
    /** Microsoft Graph tokens. Kept in the encrypted cookie, never sent to the browser's code. */
    accessToken?: string
    refreshToken?: string
    expiresAt?: number
    error?: string
  }
}
