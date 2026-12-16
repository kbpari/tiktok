-- TikTok Growth Manager V1: durable video render jobs
-- Applied to Supabase project oogitxeadwfzcqkthqol on 2026-12-16.
-- Keep this file as the reviewed schema reference for the deployed table.

create table if not exists public.video_render_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  account_id uuid references public.tiktok_accounts(id) on delete set null,
  script_id uuid references public.video_scripts(id) on delete set null,
  prompt text not null,
  provider text not null default 'auto'
    check (provider in ('auto', 'http-api', 'comfyui')),
  provider_job_id text,
  provider_payload jsonb not null default '{}'::jsonb,
  output_url text,
  status text not null default 'queued'
    check (status in ('queued', 'submitted', 'processing', 'succeeded', 'failed', 'cancelled')),
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists video_render_jobs_user_created_idx
  on public.video_render_jobs(user_id, created_at desc);
create index if not exists video_render_jobs_status_created_idx
  on public.video_render_jobs(status, created_at)
  where status in ('queued', 'submitted', 'processing');

alter table public.video_render_jobs enable row level security;

create policy "Users can view their own video jobs"
  on public.video_render_jobs for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Users can create their own video jobs"
  on public.video_render_jobs for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "Users can update their own video jobs"
  on public.video_render_jobs for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.video_render_jobs to authenticated;
grant all on public.video_render_jobs to service_role;
