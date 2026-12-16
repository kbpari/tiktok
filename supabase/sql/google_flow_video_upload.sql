-- Private storage for videos uploaded from Google Flow.
-- Supabase Free projects have a 50 MB global upload ceiling.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('tiktok-videos', 'tiktok-videos', false, 52428800, array['video/mp4'])
on conflict (id) do update
set public = false,
    file_size_limit = 52428800,
    allowed_mime_types = array['video/mp4'];

-- Each signed-in user may upload, read, and delete only inside their own UUID folder.
drop policy if exists "TikTok video upload own folder" on storage.objects;
create policy "TikTok video upload own folder"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'tiktok-videos'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists "TikTok video read own folder" on storage.objects;
create policy "TikTok video read own folder"
on storage.objects for select to authenticated
using (
  bucket_id = 'tiktok-videos'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists "TikTok video delete own folder" on storage.objects;
create policy "TikTok video delete own folder"
on storage.objects for delete to authenticated
using (
  bucket_id = 'tiktok-videos'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);
