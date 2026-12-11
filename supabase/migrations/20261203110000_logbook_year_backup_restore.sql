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
    from unnest(p_years) as selected_year
    where selected_year is null or selected_year < 2000 or selected_year > 2100
  ) then
    raise exception 'Tahun yang dipilih tidak valid.';
  end if;

  select coalesce(array_agg(a.id), array[]::uuid[])
  into v_activity_ids
  from public.activities a
  where a.tahun_pelaksanaan = any(p_years);

  if cardinality(v_activity_ids) = 0 then
    return 0;
  end if;

  delete from public.support_files sf
  using public.monthly_reports mr
  where sf.monthly_report_id = mr.id
    and mr.activity_id = any(v_activity_ids);

  delete from public.monthly_report_outputs output
  using public.monthly_reports mr
  where output.monthly_report_id = mr.id
    and mr.activity_id = any(v_activity_ids);

  delete from public.monthly_reports
  where activity_id = any(v_activity_ids);

  delete from public.target_outputs
  where activity_id = any(v_activity_ids);

  delete from public.activities
  where id = any(v_activity_ids);

  return cardinality(v_activity_ids);
end;
$$;

create or replace function public.admin_restore_logbook_backup(p_activities jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_activity jsonb;
  v_activity_row jsonb;
  v_target jsonb;
  v_report jsonb;
  v_report_row jsonb;
  v_output jsonb;
  v_file jsonb;
  v_activity_id uuid;
  v_owner_id uuid;
  v_year integer;
  v_title text;
  v_report_id uuid;
  v_existing_ids uuid[];
  v_restored integer := 0;
begin
  if jsonb_typeof(p_activities) is distinct from 'array' then
    raise exception 'Data aktivitas backup harus berupa array.';
  end if;

  for v_activity in
    select value from jsonb_array_elements(p_activities)
  loop
    if jsonb_typeof(v_activity) is distinct from 'object' then
      raise exception 'Format aktivitas backup tidak valid.';
    end if;

    v_activity_id := nullif(v_activity ->> 'id', '')::uuid;
    v_owner_id := nullif(v_activity ->> 'owner_id', '')::uuid;
    v_year := nullif(v_activity ->> 'tahun_pelaksanaan', '')::integer;
    v_title := coalesce(v_activity ->> 'judul_aktivitas', '');

    if v_activity_id is null or v_owner_id is null or v_year is null then
      raise exception 'Aktivitas backup tidak memiliki ID, pemilik, atau tahun yang valid.';
    end if;

    if v_year < 2000 or v_year > 2100 then
      raise exception 'Tahun aktivitas backup tidak valid: %.', v_year;
    end if;

    if not exists (
      select 1
      from public.profiles p
      where p.id = v_owner_id
        and p.role = 'researcher'
    ) then
      raise exception 'Profil periset untuk aktivitas "%" tidak ditemukan.', v_title;
    end if;

    if exists (
      select 1
      from public.activities a
      where a.id = v_activity_id
        and (
          a.owner_id is distinct from v_owner_id
          or a.tahun_pelaksanaan is distinct from v_year
          or a.judul_aktivitas is distinct from v_title
        )
    ) then
      raise exception 'ID aktivitas backup "%" sudah digunakan oleh data yang berbeda.', v_activity_id;
    end if;

    select array_agg(a.id)
    into v_existing_ids
    from public.activities a
    where a.id = v_activity_id
       or (
         a.owner_id = v_owner_id
         and a.tahun_pelaksanaan = v_year
         and a.judul_aktivitas = v_title
       );

    if cardinality(v_existing_ids) > 1 then
      raise exception 'Aktivitas "%" cocok dengan lebih dari satu data saat ini.', v_title;
    end if;

    if coalesce(cardinality(v_existing_ids), 0) > 0 then
      delete from public.support_files sf
      using public.monthly_reports mr
      where sf.monthly_report_id = mr.id
        and mr.activity_id = any(v_existing_ids);

      delete from public.monthly_report_outputs output
      using public.monthly_reports mr
      where output.monthly_report_id = mr.id
        and mr.activity_id = any(v_existing_ids);

      delete from public.monthly_reports
      where activity_id = any(v_existing_ids);

      delete from public.target_outputs
      where activity_id = any(v_existing_ids);

      delete from public.activities
      where id = any(v_existing_ids);
    end if;

    v_activity_row := v_activity - 'target_outputs' - 'monthly_reports';
    insert into public.activities
    select (jsonb_populate_record(null::public.activities, v_activity_row)).*;

    if jsonb_typeof(coalesce(v_activity -> 'target_outputs', '[]'::jsonb)) is distinct from 'array' then
      raise exception 'Target output aktivitas "%" tidak valid.', v_title;
    end if;

    for v_target in
      select value
      from jsonb_array_elements(coalesce(v_activity -> 'target_outputs', '[]'::jsonb))
    loop
      insert into public.target_outputs
      select (
        jsonb_populate_record(
          null::public.target_outputs,
          v_target || jsonb_build_object('activity_id', v_activity_id)
        )
      ).*;
    end loop;

    if jsonb_typeof(coalesce(v_activity -> 'monthly_reports', '[]'::jsonb)) is distinct from 'array' then
      raise exception 'Laporan bulanan aktivitas "%" tidak valid.', v_title;
    end if;

    for v_report in
      select value
      from jsonb_array_elements(coalesce(v_activity -> 'monthly_reports', '[]'::jsonb))
    loop
      v_report_id := nullif(v_report ->> 'id', '')::uuid;
      if v_report_id is null then
        raise exception 'Laporan bulanan aktivitas "%" tidak memiliki ID.', v_title;
      end if;

      v_report_row := v_report - 'support_files' - 'monthly_report_outputs';
      insert into public.monthly_reports
      select (
        jsonb_populate_record(
          null::public.monthly_reports,
          v_report_row || jsonb_build_object('activity_id', v_activity_id)
        )
      ).*;

      if jsonb_typeof(coalesce(v_report -> 'monthly_report_outputs', '[]'::jsonb)) is distinct from 'array' then
        raise exception 'Daftar output laporan "%" tidak valid.', v_report_id;
      end if;

      for v_output in
        select value
        from jsonb_array_elements(coalesce(v_report -> 'monthly_report_outputs', '[]'::jsonb))
      loop
        insert into public.monthly_report_outputs
        select (
          jsonb_populate_record(
            null::public.monthly_report_outputs,
            v_output || jsonb_build_object('monthly_report_id', v_report_id)
          )
        ).*;
      end loop;

      if jsonb_typeof(coalesce(v_report -> 'support_files', '[]'::jsonb)) is distinct from 'array' then
        raise exception 'Daftar lampiran laporan "%" tidak valid.', v_report_id;
      end if;

      for v_file in
        select value
        from jsonb_array_elements(coalesce(v_report -> 'support_files', '[]'::jsonb))
      loop
        insert into public.support_files
        select (
          jsonb_populate_record(
            null::public.support_files,
            (v_file - 'backup_file') || jsonb_build_object('monthly_report_id', v_report_id)
          )
        ).*;
      end loop;
    end loop;

    v_restored := v_restored + 1;
  end loop;

  return v_restored;
end;
$$;

revoke all on function public.admin_delete_logbook_years(integer[]) from public, anon, authenticated;
revoke all on function public.admin_restore_logbook_backup(jsonb) from public, anon, authenticated;
grant execute on function public.admin_delete_logbook_years(integer[]) to service_role;
grant execute on function public.admin_restore_logbook_backup(jsonb) to service_role;
