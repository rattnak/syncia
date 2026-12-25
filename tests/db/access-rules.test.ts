import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createDb } from './harness'

let db: Awaited<ReturnType<typeof createDb>>
let leader: string, member: string, outsider: string, supervisor: string, project: string
let n = 0

beforeAll(async () => { db = await createDb() }, 30_000)
afterAll(() => db.close())
beforeEach(async () => {
  n++
  leader = await db.addUser(`leader${n}`)
  member = await db.addUser(`member${n}`)
  outsider = await db.addUser(`outsider${n}`)
  supervisor = await db.addUser(`supervisor${n}`, 'supervisor')
  project = await db.addProject(leader, [member])
})

const membership = async (user: string) =>
  (await db.admin(`select role, status, share_with_supervisor, supervisor_id from project_members
    where project_id = $1 and user_id = $2`, [project, user]))[0]
const addTask = async (creator: string, assignee: string | null = null) =>
  (await db.as<{ id: string }>(creator, `insert into tasks (project_id, title, created_by, assignee_id)
    values ($1, 'Task', $2, $3) returning id`, [project, creator, assignee]))[0].id

describe('accounts', () => {
  it('takes the name from Microsoft and gives 20 hearts', async () => {
    expect(await db.admin(`select full_name, role from profiles where id = $1`, [leader]))
      .toEqual([{ full_name: `leader${n}`, role: 'member' }])
    expect(await db.admin(`select remaining, daily_limit from hearts where user_id = $1`, [leader]))
      .toEqual([{ remaining: 20, daily_limit: 20 }])
  })

  it('rejects addresses outside FHSU', async () => {
    for (const email of ['a@gmail.com', 'a@fhsu.edu.evil.com', null]) {
      await expect(db.admin(`insert into auth.users (email) values ($1)`, [email])).rejects.toThrow(/fhsu/)
    }
  })

  it('lets users rename themselves but not change role or email', async () => {
    await db.as(member, `update profiles set full_name = 'New' where id = $1`, [member])
    expect(await db.admin(`select full_name from profiles where id = $1`, [member])).toEqual([{ full_name: 'New' }])
    await expect(db.as(member, `update profiles set role = 'admin' where id = $1`, [member])).rejects.toThrow(/permission/)
    await expect(db.as(member, `update profiles set email = 'x@fhsu.edu' where id = $1`, [member])).rejects.toThrow(/permission/)
  })

  it('shows teammates and supervisors, but not strangers', async () => {
    const seen = (await db.as<{ id: string }>(member, `select id from profiles`)).map((r) => r.id)
    expect(seen).toEqual(expect.arrayContaining([member, leader, supervisor]))
    expect(seen).not.toContain(outsider)
  })

  it('gives signed-out callers nothing', async () => {
    for (const t of ['profiles', 'projects', 'project_members', 'tasks', 'invites', 'notifications']) {
      await expect(db.as(null, `select * from ${t}`)).rejects.toThrow(/permission/)
    }
    await expect(db.as(null, `select create_project('x')`)).rejects.toThrow(/permission/)
  })
})

describe('joining projects', () => {
  it('makes the creator the leader', async () => {
    expect(await membership(leader)).toMatchObject({ role: 'leader', status: 'active' })
    expect(await db.as(leader, `select id from projects where id = $1`, [project])).toHaveLength(1)
  })

  it('stops outsiders from adding themselves or reading anything', async () => {
    await expect(db.as(outsider, `insert into project_members (project_id, user_id, role, status)
      values ($1, $2, 'leader', 'active')`, [project, outsider])).rejects.toThrow(/permission/)
    await addTask(leader)
    for (const t of ['tasks', 'project_members']) {
      expect(await db.as(outsider, `select * from ${t} where project_id = $1`, [project])).toEqual([])
    }
    expect(await db.as(outsider, `select * from projects where id = $1`, [project])).toEqual([])
  })

  it('stops members from promoting themselves', async () => {
    await expect(db.as(member, `update project_members set role = 'leader' where user_id = $1`, [member])).rejects.toThrow(/permission/)
    await expect(db.as(member, `select set_member_role($1, $2, 'leader')`, [project, member])).rejects.toThrow(/Only leaders/)
  })

  it('lets only the invited person see and accept an invite, once', async () => {
    const token = await db.addInvite(project, leader, `Outsider${n}@fhsu.edu`)
    await expect(db.as(supervisor, `select respond_to_invite($1, true)`, [token])).rejects.toThrow(/not found/)
    expect(await db.as(outsider, `select name from projects where id = $1`, [project])).toHaveLength(1)
    await db.as(outsider, `select respond_to_invite($1, true)`, [token])
    expect(await membership(outsider)).toMatchObject({ role: 'member', status: 'active' })
    await expect(db.as(outsider, `select respond_to_invite($1, true)`, [token])).rejects.toThrow(/already accepted/)
  })

  it('handles declined and expired invites', async () => {
    const declined = await db.addInvite(project, leader, `outsider${n}@fhsu.edu`)
    await db.as(outsider, `select respond_to_invite($1, false)`, [declined])
    expect(await membership(outsider)).toBeUndefined()
    const expired = await db.addInvite(project, leader, `outsider${n}@fhsu.edu`)
    await db.admin(`update invites set expires_at = now() - interval '1 day' where token = $1`, [expired])
    await expect(db.as(outsider, `select respond_to_invite($1, true)`, [expired])).rejects.toThrow(/expired/)
    expect(await db.as(outsider, `select * from projects where id = $1`, [project])).toEqual([])
  })

  it('lets only leaders invite', async () => {
    // No "returning" here: reading the row back is refused too, which would hide an open insert.
    await expect(db.as(member, `insert into invites (project_id, invited_email, invited_by) values ($1, 'x@fhsu.edu', $2)`, [project, member]))
      .rejects.toThrow(/row-level security/)
  })

  it('hides invites, and their secret links, from everyone else', async () => {
    const token = await db.addInvite(project, leader, `outsider${n}@fhsu.edu`)
    const seenBy = (u: string) => db.as(u, `select id from invites where token = $1`, [token])
    expect(await seenBy(member)).toEqual([])
    expect(await seenBy(supervisor)).toEqual([])
    expect(await seenBy(outsider)).toHaveLength(1)
  })
})

describe('managing members', () => {
  it('lets leaders promote and remove, and removal ends access', async () => {
    await db.as(leader, `select set_member_role($1, $2, 'leader')`, [project, member])
    expect(await membership(member)).toMatchObject({ role: 'leader' })
    await db.as(leader, `select remove_member($1, $2)`, [project, member])
    expect(await membership(member)).toMatchObject({ status: 'removed' })
    expect(await db.as(member, `select * from projects where id = $1`, [project])).toEqual([])
  })

  it('brings a removed leader back as a plain member', async () => {
    await db.as(leader, `select set_member_role($1, $2, 'leader')`, [project, member])
    await db.as(leader, `select remove_member($1, $2)`, [project, member])
    const token = await db.addInvite(project, leader, `member${n}@fhsu.edu`)
    await db.as(member, `select respond_to_invite($1, true)`, [token])
    expect(await membership(member)).toMatchObject({ role: 'member', status: 'active' })
  })

  it('keeps at least one leader', async () => {
    await expect(db.as(leader, `select leave_project($1)`, [project])).rejects.toThrow(/at least one leader/)
    await expect(db.as(leader, `select set_member_role($1, $2, 'member')`, [project, leader])).rejects.toThrow(/at least one leader/)
    await expect(db.as(leader, `select remove_member($1, $2)`, [project, leader])).rejects.toThrow(/at least one leader/)
    await db.as(member, `select leave_project($1)`, [project])
    expect(await membership(member)).toMatchObject({ status: 'left' })
  })

  it('lets only leaders edit or delete the project', async () => {
    await db.as(member, `update projects set name = 'Hacked' where id = $1`, [project])
    await db.as(member, `delete from projects where id = $1`, [project])
    expect(await db.admin(`select name from projects where id = $1`, [project])).toEqual([{ name: 'Project' }])
    await db.as(leader, `delete from projects where id = $1`, [project])
    expect(await db.admin(`select * from projects where id = $1`, [project])).toEqual([])
  })
})

describe('tasks', () => {
  it('can be updated by leader, creator and assignee, but not other members', async () => {
    const task = await addTask(leader)
    const setDone = (u: string) => db.as(u, `update tasks set status = 'done' where id = $1 returning id`, [task])
    expect(await setDone(member)).toEqual([])
    await db.as(leader, `update tasks set assignee_id = $2 where id = $1`, [task, member])
    expect(await setDone(member)).toHaveLength(1)
    expect(await setDone(leader)).toHaveLength(1)
    expect(await setDone(outsider)).toEqual([])
  })

  it('can be deleted by leader and creator only', async () => {
    const remove = (u: string, task: string) => db.as(u, `delete from tasks where id = $1 returning id`, [task])
    const task = await addTask(leader, member)
    expect(await remove(member, task)).toEqual([])
    expect(await remove(outsider, task)).toEqual([])
    expect(await remove(leader, task)).toHaveLength(1)
    expect(await remove(member, await addTask(member))).toHaveLength(1)
  })

  it('cannot be moved to another project or credited to someone else', async () => {
    const task = await addTask(member)
    const other = await db.addProject(member)
    await expect(db.as(member, `update tasks set project_id = $2 where id = $1`, [task, other])).rejects.toThrow(/permission/)
    await expect(db.as(member, `insert into tasks (project_id, title, created_by) values ($1, 't', $2)`, [project, leader]))
      .rejects.toThrow(/row-level security/)
  })

  it('are out of reach after leaving', async () => {
    const task = await addTask(member)
    await db.as(member, `select leave_project($1)`, [project])
    expect(await db.as(member, `update tasks set title = 'x' where id = $1 returning id`, [task])).toEqual([])
  })
})

describe('supervisor sharing', () => {
  const logs = () => db.as(supervisor, `select title from progress_logs where project_id = $1`, [project])
  beforeEach(async () => {
    for (const u of [member, leader]) {
      await db.as(u, `insert into progress_logs (project_id, user_id, title) values ($1, $2, $3)`, [project, u, u])
    }
  })

  it('shows only the member who opted in, and stops when they opt out', async () => {
    expect(await logs()).toEqual([])
    await db.as(member, `select set_sharing($1, true, $2)`, [project, supervisor])
    expect(await logs()).toEqual([{ title: member }])
    expect(await db.as(supervisor, `select name from projects where id = $1`, [project])).toHaveLength(1)
    expect(await db.as(supervisor, `select id from profiles where id = $1`, [member])).toHaveLength(1)
    expect(await db.as(supervisor, `select user_id from project_members where project_id = $1`, [project])).toEqual([{ user_id: member }])
    expect(await db.as(supervisor, `select * from tasks where project_id = $1`, [project])).toEqual([])
    await db.as(member, `select set_sharing($1, false)`, [project])
    expect(await logs()).toEqual([])
  })

  it('stops when the member leaves', async () => {
    await db.as(member, `select set_sharing($1, true, $2)`, [project, supervisor])
    await db.as(member, `select leave_project($1)`, [project])
    expect(await logs()).toEqual([])
  })

  it('only allows real supervisors', async () => {
    await expect(db.as(member, `select set_sharing($1, true, $2)`, [project, outsider])).rejects.toThrow(/not a supervisor/)
  })
})

describe('AI quota', () => {
  it('counts down, stops at zero and refills the next day', async () => {
    const use = () => db.as<{ left: number }>(member, `select consume_heart() as left`)
    expect(await use()).toEqual([{ left: 19 }])
    await db.admin(`update hearts set remaining = 0 where user_id = $1`, [member])
    await expect(use()).rejects.toThrow(/No hearts/)
    await db.admin(`update hearts set last_reset = now() - interval '25 hours' where user_id = $1`, [member])
    expect(await use()).toEqual([{ left: 19 }])
  })

  it('cannot be refilled by the user', async () => {
    await expect(db.as(member, `update hearts set remaining = 99 where user_id = $1`, [member])).rejects.toThrow(/permission/)
    await expect(db.as(member, `delete from hearts where user_id = $1`, [member])).rejects.toThrow(/permission/)
    await expect(db.as(member, `select refund_heart($1)`, [member])).rejects.toThrow(/permission/)
  })
})
