-- Run after the migration script finishes successfully or is abandoned.
drop policy if exists support_files_inline_image_drive_migration_admin_update on public.support_files;
revoke execute on function public.count_inline_image_support_files() from authenticated;
revoke execute on function public.list_inline_image_support_files(uuid, integer) from authenticated;
