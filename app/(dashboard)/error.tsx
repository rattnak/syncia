'use client'

import { TriangleAlert } from 'lucide-react'
import { useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Message } from '@/components/ui/message'

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error) }, [error])
  return (
    <Message icon={<TriangleAlert className="h-5 w-5" />} title="This page could not be loaded" action={<Button onClick={reset}>Try again</Button>}>
      Your work is safe. If it keeps happening, tell your project leader{error.digest && <> and mention code {error.digest}</>}.
    </Message>
  )
}
