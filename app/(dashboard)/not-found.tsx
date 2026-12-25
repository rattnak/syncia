import { SearchX } from 'lucide-react'
import { Message } from '@/components/ui/message'

export default function NotFound() {
  return (
    <Message icon={<SearchX className="h-5 w-5" />} title="Page not found">
      It may have been deleted, or you may not be a member of this project.
    </Message>
  )
}
