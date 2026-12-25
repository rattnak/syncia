// Walks the pilot flow through the running app against a LOCAL Supabase.
// Usage: see "Testing" in the README. Needs APP_URL, SUPABASE_URL,
// SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY and NEXTAUTH_SECRET.
import assert from 'node:assert/strict'
import { createServerClient } from '@supabase/ssr'
import { createClient } from '@supabase/supabase-js'
import { encode } from 'next-auth/jwt'

const { APP_URL, SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, NEXTAUTH_SECRET } = process.env
for (const url of [APP_URL, SUPABASE_URL]) {
  assert(['localhost', '127.0.0.1'].includes(new URL(url).hostname), `refusing to run against ${url}`)
}

const run = Date.now().toString(36)
const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

async function person(name, role) {
  const email = `${name}_${run}@fhsu.edu`
  const password = crypto.randomUUID()
  const { data, error } = await admin.auth.admin.createUser({
    email, password, email_confirm: true, user_metadata: { full_name: name },
  })
  if (error) throw error
  const id = data.user.id
  if (role) await admin.from('profiles').update({ role }).eq('id', id)

  // Same cookies a browser has after signing in: one Supabase, one NextAuth.
  const jar = new Map()
  const direct = createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => [...jar].map(([name, value]) => ({ name, value })),
      setAll: (list) => list.forEach((c) => jar.set(c.name, c.value)),
    },
  })
  const signedIn = await direct.auth.signInWithPassword({ email, password })
  if (signedIn.error) throw signedIn.error
  jar.set('next-auth.session-token', await encode({ token: { sub: id, email }, secret: NEXTAUTH_SECRET }))

  const request = async (method, path, body, cookies = jar) => {
    const res = await fetch(APP_URL + path, {
      method,
      redirect: 'manual',
      headers: {
        cookie: [...cookies].map(([k, v]) => `${k}=${v}`).join('; '),
        'content-type': 'application/json',
      },
      body: body && JSON.stringify(body),
    })
    const text = await res.text()
    return { status: res.status, location: res.headers.get('location'), text, json: text.startsWith('{') ? JSON.parse(text) : null }
  }
  return { id, name, email, direct, jar, request }
}

let checks = 0
const failures = []
async function check(label, fn) {
  checks++
  try { await fn(); console.log(`  ok    ${label}`) }
  catch (err) { failures.push(label); console.log(`  FAIL  ${label}\n        ${err.message.split('\n').slice(0, 6).join('\n        ')}`) }
}
const expectStatus = (res, status) => { assert.equal(res.status, status, `${res.status}: ${res.text.slice(0, 200)}`); return res.json }

// The loading screen is sent first, so a hidden page answers 200 and then says "not found".
const expectHidden = (res) => {
  assert(res.status === 404 || res.text.includes('NEXT_NOT_FOUND'), `${res.status}: the page was shown`)
  assert(!res.text.includes(project.name), 'the page names the project')
}

const [leader, member, outsider, supervisor] = await Promise.all([
  person('leader'), person('member'), person('outsider'), person('supervisor', 'supervisor'),
])
let project, task, token

console.log('Sessions')
await check('dashboard opens with both sessions', async () => expectStatus(await leader.request('GET', '/dashboard'), 200))
await check('a missing Supabase session goes to login, keeping the destination', async () => {
  const only = new Map([...leader.jar].filter(([k]) => k.startsWith('next-auth')))
  const res = await leader.request('GET', '/briefing', undefined, only)
  assert.equal(res.status, 307)
  assert.match(res.location, /\/login\?callbackUrl=%2Fbriefing&error=SessionExpired/)
})
await check('a missing Microsoft session goes to login', async () => {
  const only = new Map([...leader.jar].filter(([k]) => !k.startsWith('next-auth')))
  assert.equal((await leader.request('GET', '/dashboard', undefined, only)).status, 307)
})
await check('API without a session is 401', async () => expectStatus(await leader.request('GET', '/api/hearts', undefined, new Map()), 401))

console.log('Projects and invites')
await check('leader creates a project', async () => {
  project = expectStatus(await leader.request('POST', '/api/projects', { name: 'Pilot' }), 200).project
  assert.equal(project.name, 'Pilot')
})
await check('leader invites member', async () => {
  const body = expectStatus(await leader.request('POST', '/api/invites', { projectId: project.id, email: member.email }), 200)
  token = body.inviteUrl.split('/').pop()
})
await check('member is notified', async () => {
  const { notifications } = expectStatus(await member.request('GET', '/api/notifications'), 200)
  assert.equal(notifications[0]?.type, 'invite_received')
})
await check('invite page shows the project name to the invitee only', async () => {
  assert.match((await member.request('GET', `/invites/${token}`)).text, /Pilot/)
  assert.match((await outsider.request('GET', `/invites/${token}`)).text, /Invite not found/)
})
await check('outsider cannot use the invite', async () => expectStatus(await outsider.request('POST', `/api/invites/${token}`, { action: 'accept' }), 404))
await check('member accepts, and cannot accept twice', async () => {
  assert.equal(expectStatus(await member.request('POST', `/api/invites/${token}`, { action: 'accept' }), 200).projectId, project.id)
  expectStatus(await member.request('POST', `/api/invites/${token}`, { action: 'accept' }), 409)
})
await check('all pages open for the member, with teammate names', async () => {
  for (const path of ['/dashboard', '/briefing', '/supervisor', `/projects/${project.id}`, `/projects/${project.id}/settings`]) {
    expectStatus(await member.request('GET', path), 200)
  }
  assert.match((await member.request('GET', `/projects/${project.id}`)).text, /leader/)
})

console.log('Work')
await check('leader creates a milestone and assigns a task', async () => {
  const { milestone } = expectStatus(await leader.request('POST', '/api/milestones', { projectId: project.id, title: 'M1' }), 200)
  task = expectStatus(await leader.request('POST', '/api/tasks', { projectId: project.id, milestoneId: milestone.id, title: 'T1', assigneeId: member.id }), 200).task
})
await check('a task cannot be assigned to an outsider', async () =>
  expectStatus(await leader.request('POST', '/api/tasks', { projectId: project.id, title: 'T2', assigneeId: outsider.id }), 400))
await check('assignee can mark it done with a full save, but not rename it', async () => {
  const full = { title: 'T1', description: null, assigneeId: member.id, due_date: null, priority: 'medium', status: 'done' }
  assert.equal(expectStatus(await member.request('PATCH', `/api/tasks/${task.id}`, full), 200).task.status, 'done')
  expectStatus(await member.request('PATCH', `/api/tasks/${task.id}`, { title: 'Mine' }), 403)
})
await check('subtasks and comments work', async () => {
  const { subtask } = expectStatus(await member.request('POST', `/api/tasks/${task.id}/subtasks`, { title: 'S' }), 200)
  expectStatus(await member.request('PATCH', `/api/tasks/${task.id}/subtasks/${subtask.id}`, { is_completed: true }), 200)
  const { comment } = expectStatus(await member.request('POST', `/api/tasks/${task.id}/comments`, { body: 'Hi' }), 200)
  assert.equal(comment.author.full_name, 'member')
  expectStatus(await leader.request('DELETE', `/api/tasks/${task.id}/comments/${comment.id}`), 403)
  expectStatus(await member.request('DELETE', `/api/tasks/${task.id}/comments/${comment.id}`), 200)
})
await check('activity, search and focus mode work', async () => {
  assert(expectStatus(await member.request('GET', `/api/projects/${project.id}/activity`), 200).activity.length >= 2)
  assert.equal(expectStatus(await member.request('GET', '/api/search?q=Pilot'), 200).results[0]?.title, 'Pilot')
  expectStatus(await member.request('GET', '/api/search?q=' + encodeURIComponent('a,(b)"')), 200)
  for (const focused of [[project.id], []]) expectStatus(await member.request('POST', '/api/availability', { focusedProjectIds: focused }), 200)
  assert.equal(expectStatus(await leader.request('GET', `/api/availability?projectId=${project.id}`), 200).availability[0].profiles.full_name, 'member')
})
await check('outsider gets nothing', async () => {
  expectStatus(await outsider.request('GET', `/api/tasks?projectId=${project.id}`), 403)
  expectStatus(await outsider.request('PATCH', `/api/tasks/${task.id}`, { status: 'done' }), 404)
  expectHidden(await outsider.request('GET', `/projects/${project.id}`))
})

console.log('Supervisor sharing')
await check('supervisor sees a log only while it is shared', async () => {
  const log = `Log-${run}`
  expectStatus(await member.request('POST', '/api/progress-logs', { projectId: project.id, title: log }), 200)
  const sees = async () => (await supervisor.request('GET', '/supervisor')).text.includes(log)
  assert.equal(await sees(), false)
  const share = (on) => member.request('PATCH', '/api/members/sharing', { projectId: project.id, shareWithSupervisor: on, supervisorId: supervisor.id })
  expectStatus(await share(true), 200)
  assert.equal(await sees(), true)
  expectStatus(await share(false), 200)
  assert.equal(await sees(), false)
})

console.log('Direct attacks on the database API')
await check('self-promotion, uninvited joining and quota refills all fail', async () => {
  const { direct, id } = outsider
  const attempts = [
    direct.from('profiles').update({ role: 'admin' }).eq('id', id),
    direct.from('project_members').insert({ project_id: project.id, user_id: id, role: 'leader', status: 'active' }),
    direct.from('hearts').update({ remaining: 999 }).eq('user_id', id),
    direct.rpc('refund_heart', { p_user_id: id }),
    member.direct.rpc('set_member_role', { p_project_id: project.id, p_user_id: member.id, p_role: 'leader' }),
  ]
  for (const { error } of await Promise.all(attempts)) assert(error, 'an attack succeeded')
  const { data } = await admin.from('profiles').select('role, hearts(remaining)').eq('id', id).single()
  assert.equal(data.role, 'member')
})

console.log('AI quota')
await check('a failed AI call gives the heart back', async () => {
  assert.equal(expectStatus(await member.request('GET', '/api/hearts'), 200).remaining, 20)
  expectStatus(await member.request('POST', '/api/ai/query', { query: 'hi', projectId: project.id }), 502)
  assert.equal(expectStatus(await member.request('GET', '/api/hearts'), 200).remaining, 20)
})
await check('no hearts left is a 429', async () => {
  await admin.from('hearts').update({ remaining: 0 }).eq('user_id', member.id)
  expectStatus(await member.request('POST', '/api/ai/query', { query: 'hi', projectId: project.id }), 429)
})

console.log('Members leaving')
const who = (p) => `/api/members?projectId=${project.id}&userId=${p.id}`
await check('the only leader cannot leave', async () => expectStatus(await leader.request('DELETE', `/api/projects/${project.id}`, { action: 'leave' }), 409))
await check('promote, then leave', async () => {
  expectStatus(await member.request('PATCH', who(member), { role: 'leader' }), 403)
  expectStatus(await leader.request('PATCH', who(member), { role: 'leader' }), 200)
  expectStatus(await leader.request('DELETE', `/api/projects/${project.id}`, { action: 'leave' }), 200)
  expectHidden(await leader.request('GET', `/projects/${project.id}`))
})
await check('remove a member', async () => {
  const invite = expectStatus(await member.request('POST', '/api/invites', { projectId: project.id, email: outsider.email }), 200)
  expectStatus(await outsider.request('POST', `/api/invites/${invite.inviteUrl.split('/').pop()}`, { action: 'accept' }), 200)
  expectStatus(await member.request('DELETE', who(outsider)), 200)
  expectStatus(await outsider.request('GET', `/api/tasks?projectId=${project.id}`), 403)
})
await check('delete the project', async () => {
  expectStatus(await member.request('DELETE', `/api/projects/${project.id}`, { action: 'delete' }), 200)
  const { count } = await admin.from('projects').select('*', { count: 'exact', head: true }).eq('id', project.id)
  assert.equal(count, 0)
})

console.log(`\n${checks - failures.length}/${checks} passed`)
process.exit(failures.length ? 1 : 0)
