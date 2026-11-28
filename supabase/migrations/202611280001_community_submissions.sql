-- User authored content and private feedback. Public publication is copied to
-- engineering_content only by an administrator's approval action.
create table if not exists public.user_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('formula','knowledge_article','issue','feedback')),
  title text not null check (length(trim(title)) between 3 and 180),
  category text not null default 'General',
  summary text not null default '',
  body jsonb not null default '[]'::jsonb,
  images text[] not null default '{}'::text[],
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  admin_note text not null default '',
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  published_content_id uuid references public.engineering_content(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint user_submission_max_two_images check (cardinality(images) <= 2)
);

create table if not exists public.user_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  submission_id uuid references public.user_submissions(id) on delete set null,
  title text not null,
  message text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.user_submissions enable row level security;
alter table public.user_notifications enable row level security;

drop policy if exists "owners and admins read submissions" on public.user_submissions;
create policy "owners and admins read submissions" on public.user_submissions
  for select to authenticated using (user_id = auth.uid() or public.is_admin());
drop policy if exists "users create pending submissions" on public.user_submissions;
create policy "users create pending submissions" on public.user_submissions
  for insert to authenticated with check (user_id = auth.uid() and status = 'pending');
drop policy if exists "admins review submissions" on public.user_submissions;
create policy "admins review submissions" on public.user_submissions
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admins delete submissions" on public.user_submissions;
create policy "admins delete submissions" on public.user_submissions
  for delete to authenticated using (public.is_admin());

drop policy if exists "owners and admins read notifications" on public.user_notifications;
create policy "owners and admins read notifications" on public.user_notifications
  for select to authenticated using (user_id = auth.uid() or public.is_admin());
drop policy if exists "owners mark notifications read" on public.user_notifications;
create policy "owners mark notifications read" on public.user_notifications
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "admins send notifications" on public.user_notifications;
create policy "admins send notifications" on public.user_notifications
  for insert to authenticated with check (public.is_admin());

grant select on public.user_submissions to authenticated;
grant insert(user_id,kind,title,category,summary,body,images) on public.user_submissions to authenticated;
grant update, delete on public.user_submissions to authenticated;
grant all on public.user_submissions to service_role;

grant select on public.user_notifications to authenticated;
grant update(read_at) on public.user_notifications to authenticated;
grant insert on public.user_notifications to authenticated;
grant all on public.user_notifications to service_role;

drop trigger if exists touch_user_submissions on public.user_submissions;
create trigger touch_user_submissions before update on public.user_submissions
  for each row execute function public.touch_updated_at();
drop trigger if exists audit_user_submissions on public.user_submissions;
create trigger audit_user_submissions after update or delete on public.user_submissions
  for each row execute function public.write_admin_audit();

create index if not exists user_submissions_owner_time_idx on public.user_submissions(user_id, created_at desc);
create index if not exists user_submissions_review_idx on public.user_submissions(status, created_at desc);
create index if not exists user_notifications_owner_time_idx on public.user_notifications(user_id, created_at desc);
