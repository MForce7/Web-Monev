drop policy if exists "support_files_select_own_or_admin" on public.support_files;

create policy "support_files_select_own_or_admin"
  on public.support_files
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.monthly_reports mr
      join public.activities activity
        on activity.id = mr.activity_id
      where mr.id = monthly_report_id
        and activity.owner_id = auth.uid()
    )
    or exists (
      select 1
      from public.profiles profile
      where profile.id = auth.uid()
        and profile.role = 'admin'
    )
  );
