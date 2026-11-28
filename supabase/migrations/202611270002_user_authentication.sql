-- Personal user data for MechToolbox. Roles remain in user_roles and cannot be
-- changed by an authenticated client.
alter table public.profiles add column if not exists avatar_url text not null default '';

create table if not exists public.saved_calculations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  tool_name text not null,
  expression text not null,
  result text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.user_favorites (
  user_id uuid not null references auth.users(id) on delete cascade,
  tool_name text not null,
  created_at timestamptz not null default now(),
  primary key(user_id, tool_name)
);

create table if not exists public.recent_tools (
  user_id uuid not null references auth.users(id) on delete cascade,
  tool_name text not null,
  used_at timestamptz not null default now(),
  primary key(user_id, tool_name)
);

alter table public.saved_calculations enable row level security;
alter table public.user_favorites enable row level security;
alter table public.recent_tools enable row level security;

drop policy if exists "users manage own saved calculations" on public.saved_calculations;
create policy "users manage own saved calculations" on public.saved_calculations
  for all to authenticated using(user_id = auth.uid()) with check(user_id = auth.uid());
drop policy if exists "users manage own favorites" on public.user_favorites;
create policy "users manage own favorites" on public.user_favorites
  for all to authenticated using(user_id = auth.uid()) with check(user_id = auth.uid());
drop policy if exists "users manage own recent tools" on public.recent_tools;
create policy "users manage own recent tools" on public.recent_tools
  for all to authenticated using(user_id = auth.uid()) with check(user_id = auth.uid());

grant select, insert, update, delete on public.saved_calculations, public.user_favorites, public.recent_tools to authenticated;
grant all on public.saved_calculations, public.user_favorites, public.recent_tools to service_role;

-- Users may edit only their own profile name and avatar. Email stays in Auth,
-- and role assignments remain managed exclusively by trusted admin flows.
grant update(display_name, avatar_url) on public.profiles to authenticated;

-- Feedback/reporting is a personalized feature and requires an authenticated
-- account. Administrators retain their existing management policy.
drop policy if exists "submit feedback" on public.feedback;
create policy "authenticated users submit own feedback" on public.feedback
  for insert to authenticated with check(submitted_by = auth.uid());

-- Refresh basic profile details on new email or Google OAuth sign-ins.
create or replace function public.sync_auth_profile() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
begin
  insert into public.profiles(id, display_name, avatar_url)
  values(
    new.id,
    coalesce(nullif(new.raw_user_meta_data->>'full_name',''), nullif(new.raw_user_meta_data->>'name',''), ''),
    coalesce(nullif(new.raw_user_meta_data->>'avatar_url',''), nullif(new.raw_user_meta_data->>'picture',''), '')
  )
  on conflict(id) do update set
    display_name = case when public.profiles.display_name = '' then excluded.display_name else public.profiles.display_name end,
    avatar_url = case when public.profiles.avatar_url = '' then excluded.avatar_url else public.profiles.avatar_url end;
  return new;
end $$;
revoke all on function public.sync_auth_profile() from public, anon, authenticated;
drop trigger if exists sync_mechtoolbox_auth_profile on auth.users;
create trigger sync_mechtoolbox_auth_profile after insert or update of raw_user_meta_data on auth.users
  for each row execute function public.sync_auth_profile();

insert into public.profiles(id, display_name, avatar_url)
select id,
  coalesce(nullif(raw_user_meta_data->>'full_name',''), nullif(raw_user_meta_data->>'name',''), ''),
  coalesce(nullif(raw_user_meta_data->>'avatar_url',''), nullif(raw_user_meta_data->>'picture',''), '')
from auth.users on conflict(id) do nothing;
