import { SearchX } from 'lucide-react'
import { Message } from '@/components/ui/message'

export default function NotFound() {
  return (
    <Message icon={<SearchX className="h-5 w-5" />} title="Page not found">
      Check the address, or go back to your projects.
    </Message>
  )
}
