create table if not exists public.tiktok_account_setup (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null default '',
  desired_username text not null default '',
  bio text not null default '',
  category text not null default '',
  website text not null default '',
  signup_method text not null default 'email' check (signup_method in ('email','phone','google','apple','other')),
  profile_image_path text,
  checklist jsonb not null default '{"signup_started":false,"birthdate_entered":false,"contact_verified":false,"username_set":false,"profile_completed":false}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id)
);
alter table public.tiktok_account_setup add column if not exists signup_method text not null default 'email' check (signup_method in ('email','phone','google','apple','other'));
alter table public.tiktok_account_setup enable row level security;
revoke all on table public.tiktok_account_setup from anon, authenticated;
grant select, insert, update on table public.tiktok_account_setup to authenticated;
create policy "Users read own TikTok setup" on public.tiktok_account_setup for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users create own TikTok setup" on public.tiktok_account_setup for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users update own TikTok setup" on public.tiktok_account_setup for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('tiktok-profile-assets','tiktok-profile-assets',false,5242880,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=false,file_size_limit=5242880,allowed_mime_types=array['image/jpeg','image/png','image/webp'];
create policy "TikTok setup image upload own folder" on storage.objects for insert to authenticated with check (bucket_id='tiktok-profile-assets' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy "TikTok setup image read own folder" on storage.objects for select to authenticated using (bucket_id='tiktok-profile-assets' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy "TikTok setup image delete own folder" on storage.objects for delete to authenticated using (bucket_id='tiktok-profile-assets' and (storage.foldername(name))[1]=(select auth.uid())::text);
