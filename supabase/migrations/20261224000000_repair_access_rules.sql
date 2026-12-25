-- Repairs access rules: closes ways for users to grant themselves access, and
-- opens the reads and writes the app needs in order to work.
--
-- Approach: membership, invites and AI quota are changed only through the
-- functions below. Everything else is limited by row policies plus column
-- grants, so a user cannot move a row to another project or change its owner.
--
-- Functions raise SQLSTATE 'PTnnn'; PostgREST returns that as HTTP status nnn.

-- ─── STATUSES AND LIMITS ──────────────────────────────────────────────────────

alter table public.project_members drop constraint if exists project_members_status_check;
alter table public.project_members add constraint project_members_status_check
  check (status in ('pending', 'active', 'declined', 'left', 'removed'));

alter table public.hearts alter column daily_limit set default 20;
alter table public.hearts alter column remaining set default 20;
update public.hearts set daily_limit = 20 where daily_limit = 10;

-- ─── NEW USERS ────────────────────────────────────────────────────────────────

-- Only FHSU accounts may exist, whichever way they sign up.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.email is null or lower(new.email) not like '%@fhsu.edu' then
    raise exception 'Only @fhsu.edu accounts can use Syncia.';
  end if;

  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    lower(new.email),
    nullif(trim(coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', '')), '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

update public.profiles p
set full_name = nullif(trim(coalesce(u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name', '')), '')
from auth.users u
where u.id = p.id and p.full_name is null;

create or replace function public.handle_new_user_hearts()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.hearts (user_id) values (new.id) on conflict (user_id) do nothing;
  return new;
end;
$$;

-- ─── READ HELPERS (security definer, so policies do not recurse) ──────────────

-- The signed-in user supervises this member's work on this project.
create or replace function public.is_supervisor_of(p_project_id uuid, p_member_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.project_members
    where project_id = p_project_id and user_id = p_member_id
      and status = 'active' and share_with_supervisor and supervisor_id = auth.uid()
  );
$$;

create or replace function public.can_view_project(p_project_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_project_member(p_project_id)
    or exists (
      select 1 from public.project_members
      where project_id = p_project_id
        and status = 'active' and share_with_supervisor and supervisor_id = auth.uid()
    )
    -- Someone deciding on an invite needs to see what it is for.
    or exists (
      select 1 from public.invites i join public.profiles me on me.id = auth.uid()
      where i.project_id = p_project_id and lower(i.invited_email) = lower(me.email)
        and i.status = 'pending' and i.expires_at > now()
    );
$$;

-- Includes people who have left, so their old logs and comments keep a name.
create or replace function public.can_view_profile(p_profile_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select p_profile_id = auth.uid()
    or exists (
      select 1 from public.project_members mine
      join public.project_members theirs on theirs.project_id = mine.project_id
      where mine.user_id = auth.uid() and mine.status = 'active' and theirs.user_id = p_profile_id
    )
    or exists (
      select 1 from public.project_members
      where user_id = p_profile_id
        and status = 'active' and share_with_supervisor and supervisor_id = auth.uid()
    );
$$;

-- ─── POLICIES ─────────────────────────────────────────────────────────────────

drop policy if exists "users can read own profile" on public.profiles;
drop policy if exists "users can read relevant profiles" on public.profiles;
create policy "users can read relevant profiles" on public.profiles for select to authenticated
  using (role = 'supervisor' or public.can_view_profile(id));

drop policy if exists "members can view projects they belong to" on public.projects;
drop policy if exists "users can view their projects" on public.projects;
create policy "users can view their projects" on public.projects for select to authenticated
  using (public.can_view_project(id));

drop policy if exists "authenticated users can create projects" on public.projects;
drop policy if exists "leaders can delete their projects" on public.projects;
create policy "leaders can delete their projects" on public.projects for delete to authenticated
  using (public.is_project_leader(id));

drop policy if exists "users can insert their own membership" on public.project_members;
drop policy if exists "users can update their own membership" on public.project_members;
drop policy if exists "leaders can insert members" on public.project_members;
drop policy if exists "supervisors can view shared memberships" on public.project_members;
create policy "supervisors can view shared memberships" on public.project_members for select to authenticated
  using (supervisor_id = auth.uid() and share_with_supervisor and status = 'active');

drop policy if exists "invitees can update their invite status" on public.invites;
drop policy if exists "leaders can create invites" on public.invites;
create policy "leaders can create invites" on public.invites for insert to authenticated
  with check (public.is_project_leader(project_id) and invited_by = auth.uid() and status = 'pending');

drop policy if exists "users can upsert own availability" on public.availability;
create policy "users can upsert own availability" on public.availability for insert to authenticated
  with check (auth.uid() = user_id and public.is_project_member(project_id));
drop policy if exists "users can update own availability" on public.availability;
create policy "users can update own availability" on public.availability for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id and public.is_project_member(project_id));

drop policy if exists "users can update own progress logs" on public.progress_logs;
create policy "users can update own progress logs" on public.progress_logs for update to authenticated
  using (auth.uid() = user_id and public.is_project_member(project_id));
drop policy if exists "supervisors can view shared logs" on public.progress_logs;
create policy "supervisors can view shared logs" on public.progress_logs for select to authenticated
  using (public.is_supervisor_of(project_id, user_id));

drop policy if exists "users can insert own hearts" on public.hearts;
drop policy if exists "users can update own hearts" on public.hearts;

drop policy if exists "members insert milestones" on public.milestones;
create policy "members insert milestones" on public.milestones for insert to authenticated
  with check (public.is_project_member(project_id) and created_by = auth.uid());
drop policy if exists "leaders update milestones" on public.milestones;
create policy "leaders update milestones" on public.milestones for update to authenticated
  using (public.is_project_member(project_id)
    and (public.is_project_leader(project_id) or created_by = auth.uid()));

drop policy if exists "members insert tasks" on public.tasks;
create policy "members insert tasks" on public.tasks for insert to authenticated
  with check (public.is_project_member(project_id) and created_by = auth.uid());
-- The API lets assignees change only the status.
drop policy if exists "leaders update tasks" on public.tasks;
drop policy if exists "leaders creators and assignees update tasks" on public.tasks;
create policy "leaders creators and assignees update tasks" on public.tasks for update to authenticated
  using (public.is_project_member(project_id)
    and (public.is_project_leader(project_id) or auth.uid() in (created_by, assignee_id)))
  with check (public.is_project_member(project_id));
drop policy if exists "leaders delete tasks" on public.tasks;
create policy "leaders delete tasks" on public.tasks for delete to authenticated
  using (public.is_project_member(project_id)
    and (public.is_project_leader(project_id) or created_by = auth.uid()));

-- ─── GRANTS ───────────────────────────────────────────────────────────────────
-- Stated in full, so the result does not depend on the project's defaults.

revoke all on public.profiles, public.projects, public.project_members, public.invites,
  public.availability, public.progress_logs, public.hearts, public.ai_audit_log,
  public.milestones, public.tasks, public.subtasks, public.notifications,
  public.task_comments, public.activity_feed
  from anon, authenticated;

grant all on public.profiles, public.projects, public.project_members, public.invites,
  public.availability, public.progress_logs, public.hearts, public.ai_audit_log,
  public.milestones, public.tasks, public.subtasks, public.notifications,
  public.task_comments, public.activity_feed
  to service_role;

grant select on public.profiles, public.projects, public.project_members, public.invites,
  public.availability, public.progress_logs, public.hearts, public.ai_audit_log,
  public.milestones, public.tasks, public.subtasks, public.notifications,
  public.task_comments, public.activity_feed
  to authenticated;

grant insert on public.invites, public.availability, public.progress_logs, public.ai_audit_log,
  public.milestones, public.tasks, public.subtasks, public.task_comments to authenticated;
grant delete on public.projects, public.progress_logs, public.milestones, public.tasks,
  public.subtasks, public.task_comments to authenticated;

grant update (full_name) on public.profiles to authenticated;
grant update (name, description, teams_channel_id, teams_channel_url) on public.projects to authenticated;
grant update on public.availability to authenticated;
grant update (title, description, status, updated_at) on public.progress_logs to authenticated;
grant update (title, description, target_date, status, updated_at) on public.milestones to authenticated;
grant update (title, description, assignee_id, due_date, priority, status, milestone_id, updated_at)
  on public.tasks to authenticated;
grant update (title, is_completed, assignee_id, due_date) on public.subtasks to authenticated;
grant update (is_read) on public.notifications to authenticated;
grant update (body, updated_at) on public.task_comments to authenticated;

-- ─── PROJECT AND MEMBERSHIP CHANGES ───────────────────────────────────────────

create or replace function public.create_project(p_name text, p_description text default null)
returns public.projects language plpgsql security definer set search_path = public as $$
declare
  v_project public.projects;
begin
  if auth.uid() is null then raise exception 'Unauthorized' using errcode = 'PT401'; end if;
  if nullif(trim(p_name), '') is null then
    raise exception 'A project needs a name.' using errcode = 'PT400';
  end if;

  insert into public.projects (name, description, created_by)
  values (trim(p_name), nullif(trim(p_description), ''), auth.uid())
  returning * into v_project;

  insert into public.project_members (project_id, user_id, role, status, joined_at)
  values (v_project.id, auth.uid(), 'leader', 'active', now());

  return v_project;
end;
$$;

-- Accept or decline an invite. Returns the project id.
create or replace function public.respond_to_invite(p_token uuid, p_accept boolean)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_invite public.invites;
begin
  select i.* into v_invite
  from public.invites i join public.profiles me on me.id = auth.uid()
  where i.token = p_token and lower(i.invited_email) = lower(me.email)
  for update of i;

  if not found then raise exception 'Invite not found.' using errcode = 'PT404'; end if;
  if v_invite.status <> 'pending' then
    raise exception 'Invite already %.', v_invite.status using errcode = 'PT409';
  end if;
  if v_invite.expires_at < now() then
    raise exception 'This invite has expired.' using errcode = 'PT410';
  end if;

  update public.invites set status = case when p_accept then 'accepted' else 'declined' end
  where id = v_invite.id;

  if p_accept then
    -- A returning member starts again as a plain member with sharing off.
    insert into public.project_members (project_id, user_id, role, status, joined_at)
    values (v_invite.project_id, auth.uid(), 'member', 'active', now())
    on conflict (project_id, user_id) do update
      set role = 'member', status = 'active', joined_at = now(),
          share_with_supervisor = false, supervisor_id = null
      where project_members.status <> 'active';
  end if;

  return v_invite.project_id;
end;
$$;

-- Shared by the functions below. Locks the project so that two leaders cannot
-- step down at the same moment and leave it without one.
create or replace function public.assert_not_last_leader(p_project_id uuid, p_user_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform 1 from public.projects where id = p_project_id for update;
  if public.is_project_leader(p_project_id, p_user_id) and not exists (
    select 1 from public.project_members
    where project_id = p_project_id and user_id <> p_user_id
      and role = 'leader' and status = 'active'
  ) then
    raise exception 'A project needs at least one leader. Promote another member first.'
      using errcode = 'PT409';
  end if;
end;
$$;

create or replace function public.leave_project(p_project_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.assert_not_last_leader(p_project_id, auth.uid());
  update public.project_members
  set status = 'left', share_with_supervisor = false, supervisor_id = null
  where project_id = p_project_id and user_id = auth.uid() and status = 'active';
  if not found then
    raise exception 'You are not an active member of this project.' using errcode = 'PT404';
  end if;
end;
$$;

create or replace function public.remove_member(p_project_id uuid, p_user_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  -- Lock before checking, so a leader who is being demoted cannot act.
  perform public.assert_not_last_leader(p_project_id, p_user_id);
  if not public.is_project_leader(p_project_id) then
    raise exception 'Only leaders can remove members.' using errcode = 'PT403';
  end if;
  update public.project_members
  set status = 'removed', share_with_supervisor = false, supervisor_id = null
  where project_id = p_project_id and user_id = p_user_id and status in ('active', 'pending');
  if not found then raise exception 'Member not found.' using errcode = 'PT404'; end if;
end;
$$;

create or replace function public.set_member_role(p_project_id uuid, p_user_id uuid, p_role text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_role is null or p_role not in ('leader', 'member') then
    raise exception 'Role must be leader or member.' using errcode = 'PT400';
  end if;
  if p_role = 'member' then
    perform public.assert_not_last_leader(p_project_id, p_user_id);
  end if;
  if not public.is_project_leader(p_project_id) then
    raise exception 'Only leaders can change member roles.' using errcode = 'PT403';
  end if;
  update public.project_members set role = p_role
  where project_id = p_project_id and user_id = p_user_id and status = 'active';
  if not found then raise exception 'Member not found.' using errcode = 'PT404'; end if;
end;
$$;

-- Members choose for themselves whether a supervisor can read their logs.
create or replace function public.set_sharing(p_project_id uuid, p_share boolean, p_supervisor_id uuid default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_share and p_supervisor_id is null then
    raise exception 'Choose a supervisor to share with.' using errcode = 'PT400';
  end if;
  if p_supervisor_id is not null and not exists (
    select 1 from public.profiles where id = p_supervisor_id and role = 'supervisor'
  ) then
    raise exception 'That person is not a supervisor.' using errcode = 'PT400';
  end if;
  update public.project_members
  set share_with_supervisor = coalesce(p_share, false), supervisor_id = p_supervisor_id
  where project_id = p_project_id and user_id = auth.uid() and status = 'active';
  if not found then
    raise exception 'You are not an active member of this project.' using errcode = 'PT404';
  end if;
end;
$$;

-- ─── AI QUOTA ─────────────────────────────────────────────────────────────────
-- Refills on first use each day (Kansas time), so no scheduled job is needed.

create or replace function public.get_hearts()
returns public.hearts language plpgsql security definer set search_path = public as $$
declare
  v_hearts public.hearts;
begin
  if auth.uid() is null then raise exception 'Unauthorized' using errcode = 'PT401'; end if;
  insert into public.hearts (user_id) values (auth.uid()) on conflict (user_id) do nothing;
  update public.hearts set remaining = daily_limit, last_reset = now()
  where user_id = auth.uid()
    and (last_reset at time zone 'America/Chicago')::date < (now() at time zone 'America/Chicago')::date;
  select * into v_hearts from public.hearts where user_id = auth.uid();
  return v_hearts;
end;
$$;

create or replace function public.consume_heart()
returns integer language plpgsql security definer set search_path = public as $$
declare
  v_remaining integer;
begin
  perform public.get_hearts();
  update public.hearts set remaining = remaining - 1
  where user_id = auth.uid() and remaining > 0
  returning remaining into v_remaining;
  if not found then
    raise exception 'No hearts remaining. Try again tomorrow.' using errcode = 'PT429';
  end if;
  return v_remaining;
end;
$$;

-- Gives a heart back when the AI call fails. Server only.
create or replace function public.refund_heart(p_user_id uuid)
returns void language sql security definer set search_path = public as $$
  update public.hearts set remaining = least(remaining + 1, daily_limit) where user_id = p_user_id;
$$;

-- ─── WHO MAY CALL WHAT ────────────────────────────────────────────────────────

revoke execute on function
  public.create_project(text, text), public.respond_to_invite(uuid, boolean),
  public.leave_project(uuid), public.remove_member(uuid, uuid),
  public.set_member_role(uuid, uuid, text), public.set_sharing(uuid, boolean, uuid),
  public.get_hearts(), public.consume_heart(),
  public.refund_heart(uuid), public.assert_not_last_leader(uuid, uuid)
  from public, anon, authenticated;

grant execute on function
  public.create_project(text, text), public.respond_to_invite(uuid, boolean),
  public.leave_project(uuid), public.remove_member(uuid, uuid),
  public.set_member_role(uuid, uuid, text), public.set_sharing(uuid, boolean, uuid),
  public.get_hearts(), public.consume_heart()
  to authenticated;
grant execute on function public.refund_heart(uuid) to service_role;
