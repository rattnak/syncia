'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { Button, buttonClass } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Field, Input, Textarea } from '@/components/ui/field'
import { useToast } from '@/components/ui/toast'
import { api } from '@/lib/fetcher'

export default function NewProjectPage() {
  const router = useRouter()
  const toast = useToast()
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [saving, setSaving] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      const { project } = await api<{ project: { id: string } }>('POST', '/api/projects', { name: name.trim(), description: description.trim() || null })
      router.push(`/projects/${project.id}`)
    } catch (err) {
      toast.error(err)
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto max-w-lg">
      <h1 className="mb-5 text-2xl font-semibold tracking-tight">New project</h1>
      <Card>
        <form onSubmit={submit} className="space-y-4 p-5">
          <Field label="Name"><Input autoFocus required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder="TILT Website Redesign" /></Field>
          <Field label="Description (optional)"><Textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What is this project about?" /></Field>
          <div className="flex justify-end gap-2">
            <Link href="/dashboard" className={buttonClass('ghost')}>Cancel</Link>
            <Button type="submit" loading={saving} disabled={!name.trim()}>Create project</Button>
          </div>
        </form>
      </Card>
    </div>
  )
}
