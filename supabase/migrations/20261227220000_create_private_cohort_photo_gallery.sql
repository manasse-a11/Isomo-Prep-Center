-- Private cohort photo gallery.
-- Store files under cohort-i/, cohort-ii/, cohort-iii/, etc.
-- Approved learners can read only the folder matching their own approved profile cohort.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cohort-photos', 'cohort-photos', false, 20971520, array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Approved learners can view only their own cohort photos" on storage.objects;
create policy "Approved learners can view only their own cohort photos"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'cohort-photos'
  and exists (
    select 1
    from public.isomo_profiles p
    join public.isomo_access_requests r on r.user_id = p.id
    where p.id = (select auth.uid())
      and r.status = 'approved'
      and lower(regexp_replace(trim(p.cohort), '[^a-z0-9]+', '-', 'g')) = (storage.foldername(name))[1]
  )
);
