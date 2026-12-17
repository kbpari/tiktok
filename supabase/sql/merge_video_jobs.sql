-- Browser-free video merging jobs processed by GitHub Actions.
create table if not exists public.merge_video_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  account_id uuid references public.tiktok_accounts(id) on delete set null,
  title text not null,
  caption text not null default '',
  hashtags text[] not null default '{}',
  prompt text not null default '',
  voiceover text not null default '',
  storyboard text not null default '',
  duration_seconds integer not null default 30,
  input_paths text[] not null,
  output_path text,
  script_id uuid references public.video_scripts(id) on delete set null,
  generated_video_id uuid,
  status text not null default 'queued' check (status in ('queued','processing','succeeded','failed')),
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz
);
create index if not exists merge_video_jobs_user_created_idx
  on public.merge_video_jobs(user_id, created_at desc);
alter table public.merge_video_jobs enable row level security;
drop policy if exists "Users can view their own merge jobs" on public.merge_video_jobs;
create policy "Users can view their own merge jobs"
  on public.merge_video_jobs for select to authenticated
  using ((select auth.uid()) = user_id);
drop policy if exists "Users can create their own merge jobs" on public.merge_video_jobs;
create policy "Users can create their own merge jobs"
  on public.merge_video_jobs for insert to authenticated
  with check ((select auth.uid()) = user_id);
grant select, insert on public.merge_video_jobs to authenticated;
grant all on public.merge_video_jobs to service_role;
