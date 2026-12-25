import type { Metadata } from 'next'
import localFont from 'next/font/local'
import './globals.css'
import Providers from './providers'

const geist = localFont({ src: './fonts/GeistVF.woff', variable: '--font-sans', weight: '100 900' })

export const metadata: Metadata = {
  title: 'Syncia',
  description: 'Project-scoped team coordination for FHSU staff',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={geist.variable}>
      <body><Providers>{children}</Providers></body>
    </html>
  )
}
