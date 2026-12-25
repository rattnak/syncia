'use client'

import { CalendarPlus, Settings, Sparkles } from 'lucide-react'
import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import ActivityFeed from '@/components/ActivityFeed'
import AskAI from '@/components/AskAI'
import TaskBoard from '@/components/project/TaskBoard'
import TaskPanel from '@/components/project/TaskPanel'
import { InviteCard, SharingCard, TeamList } from '@/components/project/Team'
import type { Member, People, Person, ProjectInfo } from '@/components/project/types'
import Updates from '@/components/project/Updates'
import { Button, buttonClass } from '@/components/ui/button'
import { SidePanel } from '@/components/ui/dialog'
import { isTeamsUrl, newMeetingUrl } from '@/lib/m365-links'
import { cn } from '@/lib/utils'
import type { Milestone, ProgressLog, Subtask, Task } from '@/types/database'

const TABS = { work: 'Work', updates: 'Updates', team: 'Team' } as const
export type Tab = keyof typeof TABS

interface Props {
  project: ProjectInfo
  me: string
  isLeader: boolean
  members: Member[]
  people: People
  focused: string[]
  supervisors: Person[]
  sharedWith: string | null
  milestones: Milestone[]
  tasks: Task[]
  subtasks: Subtask[]
  logs: ProgressLog[]
  initialTab: Tab
  initialTaskId: string | null
}

export default function ProjectPageClient({ project, me, isLeader, people, focused, supervisors, sharedWith, initialTab, initialTaskId, ...initial }: Props) {
  const [tab, setTab] = useState<Tab>(initialTab)
  const [members, setMembers] = useState(initial.members)
  const [milestones, setMilestones] = useState(initial.milestones)
  const [tasks, setTasks] = useState(initial.tasks)
  const [subtasks, setSubtasks] = useState(initial.subtasks)
  const [logs, setLogs] = useState(initial.logs)
  const [asking, setAsking] = useState(false)
  // The task stays set while its panel slides out, so the panel does not go blank.
  const [taskId, setTaskId] = useState(initialTaskId)
  const [taskOpen, setTaskOpen] = useState(Boolean(initialTaskId))
  const task = tasks.find((t) => t.id === taskId)

  // A search result or notification can point to a task on the page already open.
  useEffect(() => {
    if (!initialTaskId) return
    setTaskId(initialTaskId)
    setTaskOpen(true)
  }, [initialTaskId])

  // Keep the address in step, so a reload or a shared link opens the same view.
  const setUrl = useCallback((params: { tab: Tab; task?: string | null }) => {
    const query = new URLSearchParams()
    if (params.tab !== 'work') query.set('tab', params.tab)
    if (params.task) query.set('task', params.task)
    window.history.replaceState(null, '', `${window.location.pathname}${query.size ? `?${query}` : ''}`)
  }, [])

  const openTask = (id: string) => { setTaskId(id); setTaskOpen(true); setUrl({ tab, task: id }) }
  const closeTask = () => { setTaskOpen(false); setUrl({ tab }) }
  const selectTab = (next: Tab) => { setTab(next); setUrl({ tab: next }) }

  const assignable = members.filter((m) => m.status === 'active' && people[m.user_id]).map((m) => people[m.user_id])
  const others = assignable.filter((p) => p.id !== me)
  const count = { work: tasks.filter((t) => t.status !== 'done' && t.status !== 'cancelled').length, updates: logs.length, team: assignable.length }

  return (
    <div>
      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900">{project.name}</h1>
          {project.description && <p className="mt-1 max-w-2xl text-sm text-gray-600">{project.description}</p>}
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Button variant="secondary" onClick={() => setAsking(true)}><Sparkles className="h-4 w-4" aria-hidden />Ask AI</Button>
          {others.length > 0 && (
            <a href={newMeetingUrl(`${project.name} meeting`, others.map((p) => p.email))} target="_blank" rel="noreferrer" className={buttonClass('secondary')}>
              <CalendarPlus className="h-4 w-4" aria-hidden />Schedule
            </a>
          )}
          {isTeamsUrl(project.teams_channel_url) && (
            <a href={project.teams_channel_url} target="_blank" rel="noreferrer" aria-label="Open in Teams" className={buttonClass('secondary')}><span className="hidden sm:inline">Open in</span>Teams</a>
          )}
          <Link href={`/projects/${project.id}/settings`} aria-label="Project settings" className={buttonClass('secondary', 'md', 'w-9 px-0')}><Settings className="h-4 w-4" /></Link>
        </div>
      </header>

      <div role="tablist" aria-label="Project sections" className="mb-5 mt-5 flex gap-5 border-b border-gray-200">
        {(Object.keys(TABS) as Tab[]).map((key, i, keys) => (
          <button
            key={key}
            id={`tab-${key}`}
            type="button"
            role="tab"
            aria-selected={tab === key}
            aria-controls="project-section"
            tabIndex={tab === key ? 0 : -1}
            onClick={() => selectTab(key)}
            onKeyDown={(e) => {
              const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
              if (!step) return
              const next = keys[(i + step + keys.length) % keys.length]
              selectTab(next)
              document.getElementById(`tab-${next}`)?.focus()
            }}
            className={cn('-mb-px flex items-center gap-1.5 border-b-2 pb-2.5 text-sm font-medium transition-colors', tab === key ? 'border-blue-600 text-gray-900' : 'border-transparent text-gray-600 hover:text-gray-900')}
          >
            {TABS[key]}
            <span className="text-xs font-normal tabular-nums text-gray-500">{count[key]}</span>
          </button>
        ))}
      </div>

      <div key={tab} id="project-section" role="tabpanel" aria-labelledby={`tab-${tab}`} className="fade-in">
        {tab === 'work' && (
          <TaskBoard
            projectId={project.id} me={me} isLeader={isLeader} people={people} assignable={assignable}
            milestones={milestones} setMilestones={setMilestones} tasks={tasks} setTasks={setTasks} subtasks={subtasks}
            onOpenTask={openTask}
          />
        )}
        {tab === 'updates' && (
          <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <Updates projectId={project.id} me={me} people={people} logs={logs} setLogs={setLogs} />
            <ActivityFeed projectId={project.id} />
          </div>
        )}
        {tab === 'team' && (
          <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <TeamList projectId={project.id} me={me} isLeader={isLeader} members={members} setMembers={setMembers} people={people} focused={focused} />
            <div className="space-y-5">
              {isLeader && <InviteCard projectId={project.id} projectName={project.name} />}
              <SharingCard projectId={project.id} supervisors={supervisors} initialSupervisorId={sharedWith} />
            </div>
          </div>
        )}
      </div>

      {task && (
        <TaskPanel
          key={task.id}
          task={task} open={taskOpen} me={me} isLeader={isLeader} milestones={milestones} assignable={assignable}
          subtasks={subtasks.filter((s) => s.task_id === task.id)} setSubtasks={setSubtasks}
          onClose={closeTask}
          onSaved={(saved) => setTasks((all) => all.map((t) => (t.id === saved.id ? saved : t)))}
          onDeleted={(id) => { closeTask(); setTasks((all) => all.filter((t) => t.id !== id)) }}
        />
      )}
      <SidePanel open={asking} title="Ask AI about this project" onClose={() => setAsking(false)}>
        <AskAI projectId={project.id} members={assignable} />
      </SidePanel>
    </div>
  )
}
