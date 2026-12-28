-- Temporary access for the authenticated admin running the one-time Drive migration.
-- Run only after 20261228120000_inline_image_drive_migration_helpers.sql.

create or replace function public.count_inline_image_support_files()
returns bigint
language sql
stable
security invoker
set search_path = public
as $$
  select count(*)
  from public.support_files
  where storage_path is null
    and left(url, 11) = 'data:image/'
    and public.is_admin();
$$;

create or replace function public.list_inline_image_support_files(
  p_after_id uuid default null,
  p_limit integer default 25
)
returns table (
  id uuid,
  monthly_report_id uuid,
  label text,
  url text,
  mime_type text
)
language sql
stable
security invoker
set search_path = public
as $$
  select
    file.id,
    file.monthly_report_id,
    file.label,
    file.url,
    file.mime_type
  from public.support_files as file
  where file.storage_path is null
    and left(file.url, 11) = 'data:image/'
    and file.id > coalesce(p_after_id, '00000000-0000-0000-0000-000000000000'::uuid)
    and public.is_admin()
  order by file.id
  limit least(greatest(coalesce(p_limit, 25), 1), 100);
$$;

grant execute on function public.count_inline_image_support_files() to authenticated;
grant execute on function public.list_inline_image_support_files(uuid, integer) to authenticated;

drop policy if exists support_files_inline_image_drive_migration_admin_update on public.support_files;
create policy support_files_inline_image_drive_migration_admin_update
  on public.support_files
  for update
  to authenticated
  using (
    public.is_admin()
    and storage_path is null
    and left(url, 11) = 'data:image/'
  )
  with check (
    public.is_admin()
    and storage_path is not null
    and url is null
  );
