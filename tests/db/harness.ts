import { PGlite } from '@electric-sql/pglite'
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

const MIGRATIONS = path.resolve(__dirname, '../../supabase/migrations')

// The parts of Supabase that the migrations rely on. Default privileges are the
// permissive ones, so a migration that forgets to lock something down is caught.
const SUPABASE_STUB = `
  create role anon nologin; create role authenticated nologin;
  create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (
    id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb default '{}'
  );
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth, public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
`

export async function createDb() {
  const db = new PGlite()
  await db.exec(SUPABASE_STUB)
  for (const file of readdirSync(MIGRATIONS).filter((f) => /^\d{14}_.*\.sql$/.test(f)).sort()) {
    try {
      await db.exec(readFileSync(path.join(MIGRATIONS, file), 'utf8'))
    } catch (err) {
      throw new Error(`${file}: ${(err as Error).message}`)
    }
  }

  type Row = Record<string, unknown>

  /** Run SQL with full rights, for setup and for checking results. */
  const admin = async <T = Row>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows

  /** Run SQL the way a signed-in user reaches the database through the public API. */
  const as = <T = Row>(userId: string | null, sql: string, params: unknown[] = []) =>
    db.transaction(async (tx) => {
      await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [userId ?? ''])
      await tx.exec(`set local role ${userId ? 'authenticated' : 'anon'}`)
      return (await tx.query<T>(sql, params)).rows
    })

  const addUser = async (name: string, role = 'member') => {
    const [{ id }] = await admin<{ id: string }>(
      `insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id`,
      [`${name}@fhsu.edu`, { full_name: name }]
    )
    if (role !== 'member') await admin(`update profiles set role = $2 where id = $1`, [id, role])
    return id
  }

  const addProject = async (leader: string, members: string[] = []) => {
    const [{ id }] = await as<{ id: string }>(leader, `select id from create_project('Project')`)
    for (const m of members) {
      await admin(`insert into project_members (project_id, user_id, status) values ($1, $2, 'active')`, [id, m])
    }
    return id
  }

  const addInvite = async (projectId: string, leader: string, email: string) => {
    const [{ token }] = await as<{ token: string }>(
      leader,
      `insert into invites (project_id, invited_email, invited_by) values ($1, $2, $3) returning token`,
      [projectId, email, leader]
    )
    return token
  }

  return { admin, as, addUser, addProject, addInvite, close: () => db.close() }
}
