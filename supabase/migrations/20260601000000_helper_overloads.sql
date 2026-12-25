-- One-argument versions of the membership helpers, for the signed-in user.
-- The policies in 20260624000000 and later call these. This file is dated
-- before them so that the migrations also run in order on an empty database.

create or replace function public.is_project_member(p_project_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_project_member(p_project_id, auth.uid());
$$;

create or replace function public.is_project_leader(p_project_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_project_leader(p_project_id, auth.uid());
$$;
