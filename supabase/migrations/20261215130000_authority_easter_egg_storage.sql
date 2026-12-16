insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('easter-eggs', 'easter-eggs', true, 65536, array['application/octet-stream'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "Public can read authority easter egg"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'easter-eggs');

create policy "Admins can upload authority easter egg"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'easter-eggs'
    and exists (
      select 1 from public.profiles
      where profiles.id = auth.uid() and profiles.role = 'admin'
    )
  );

create policy "Admins can update authority easter egg"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'easter-eggs'
    and exists (
      select 1 from public.profiles
      where profiles.id = auth.uid() and profiles.role = 'admin'
    )
  )
  with check (
    bucket_id = 'easter-eggs'
    and exists (
      select 1 from public.profiles
      where profiles.id = auth.uid() and profiles.role = 'admin'
    )
  );
