create or replace function public.admin_delete_logbook_years(p_years integer[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_activity_ids uuid[];
begin
  if p_years is null or cardinality(p_years) = 0 then
    raise exception 'Pilih minimal satu tahun.';
  end if;

  if exists (
    select 1
    from unnest(p_years) as selected(value)
    where selected.value is null or selected.value < 2000 or selected.value > 2100
  ) then
    raise exception 'Tahun yang dipilih tidak valid.';
  end if;

  select coalesce(array_agg(distinct activity.id), array[]::uuid[])
  into v_activity_ids
  from public.activities as activity
  where exists (
    select 1
    from unnest(p_years) as selected(value)
    where activity.bulan_mulai_pelaksanaan <= make_date(selected.value, 12, 31)
      and activity.bulan_selesai_pelaksanaan >= make_date(selected.value, 1, 1)
  );

  if cardinality(v_activity_ids) = 0 then
    return 0;
  end if;

  delete from public.support_files as file
  using public.monthly_reports as report
  where file.monthly_report_id = report.id
    and report.activity_id = any(v_activity_ids);

  delete from public.monthly_report_outputs as output
  using public.monthly_reports as report
  where output.monthly_report_id = report.id
    and report.activity_id = any(v_activity_ids);

  delete from public.monthly_reports
  where activity_id = any(v_activity_ids);

  delete from public.target_outputs
  where activity_id = any(v_activity_ids);

  delete from public.activities
  where id = any(v_activity_ids);

  return cardinality(v_activity_ids);
end;
$$;
