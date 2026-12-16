create or replace function public.set_monthly_report_year_from_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.tahun is null then
    select activity.tahun_pelaksanaan
    into new.tahun
    from public.activities as activity
    where activity.id = new.activity_id;
  end if;

  if new.tahun is null then
    raise exception 'Tahun laporan wajib diisi atau aktivitas induk harus memiliki tahun pelaksanaan.';
  end if;

  return new;
end;
$$;

drop trigger if exists monthly_reports_set_year_from_activity on public.monthly_reports;
create trigger monthly_reports_set_year_from_activity
before insert or update of activity_id, tahun on public.monthly_reports
for each row
execute function public.set_monthly_report_year_from_activity();

revoke all on function public.set_monthly_report_year_from_activity() from public, anon, authenticated;
