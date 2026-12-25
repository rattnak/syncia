import type { MemberRole, MemberStatus } from '@/types/database'

export interface Person { id: string; name: string; email: string }

/** Everyone mentioned on the page by id, including people who have left. */
export type People = Record<string, Person>

export interface Member { user_id: string; role: MemberRole; status: MemberStatus }

export interface ProjectInfo {
  id: string
  name: string
  description: string | null
  teams_channel_url: string | null
}

export const nameOf = (people: People, id: string | null | undefined) => (id && people[id]?.name) || 'Someone'
