--
-- PostgreSQL database dump
--

\restrict xQ1bOMVUGRySjtjaNNRObpWKQue15QuOGhKOGn2hfH9HkOvHFqcNjSb4AUDbdhE

-- Dumped from database version 17.11
-- Dumped by pg_dump version 19.0

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: public; Type: SCHEMA; Schema: -; Owner: pg_database_owner
--

CREATE SCHEMA public;


ALTER SCHEMA public OWNER TO pg_database_owner;

--
-- Name: SCHEMA public; Type: COMMENT; Schema: -; Owner: pg_database_owner
--

COMMENT ON SCHEMA public IS 'standard public schema';


--
-- Name: admin_bulk_update_activity_funding(uuid[], text, text, text); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.admin_bulk_update_activity_funding(p_activity_ids uuid[], p_kategori_pendanaan text, p_unit_pengampu_difa text, p_program_skema_pendanaan text) RETURNS TABLE(updated_activity_count bigint, updated_account_count bigint)
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_activity_count bigint;
  v_account_count bigint;
  v_updated_count bigint;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Akses ditolak.';
  end if;

  if p_activity_ids is null
    or cardinality(p_activity_ids) = 0
    or array_position(p_activity_ids, null::uuid) is not null then
    raise exception 'Pilih setidaknya satu kegiatan yang valid.';
  end if;

  if p_kategori_pendanaan is null
    or p_kategori_pendanaan not in ('Rupiah Murni', 'PNBP') then
    raise exception 'Kategori pendanaan tidak valid.';
  end if;

  if p_unit_pengampu_difa is null
    or p_unit_pengampu_difa not in ('ORPA', 'DFRI') then
    raise exception 'Unit Pengampu DIPA harus ORPA atau DFRI.';
  end if;

  if p_kategori_pendanaan = 'PNBP' and p_unit_pengampu_difa <> 'ORPA' then
    raise exception 'Kategori PNBP hanya boleh menggunakan Unit Pengampu DIPA ORPA.';
  end if;

  if p_program_skema_pendanaan is null
    or (p_unit_pengampu_difa = 'ORPA' and p_program_skema_pendanaan not in ('RIIM', 'PRIS', 'Hibah'))
    or (p_unit_pengampu_difa = 'DFRI' and p_program_skema_pendanaan <> 'SBKU') then
    raise exception 'Program/Skema Pendanaan tidak sesuai dengan Unit Pengampu DIPA.';
  end if;

  select count(*), count(distinct a.owner_id)
  into v_activity_count, v_account_count
  from public.activities a
  where a.id = any(p_activity_ids);

  if v_activity_count <> cardinality(p_activity_ids) then
    raise exception 'Satu atau beberapa kegiatan tidak ditemukan atau dipilih lebih dari sekali.';
  end if;

  if exists (
    select 1
    from public.activities a
    left join public.profiles p on p.id = a.owner_id
    where a.id = any(p_activity_ids)
      and p.role is distinct from 'researcher'
  ) then
    raise exception 'Kegiatan yang dipilih harus dimiliki akun periset.';
  end if;

  update public.activities
  set kategori_pendanaan = p_kategori_pendanaan,
      unit_pengampu_difa = p_unit_pengampu_difa,
      program_skema_pendanaan = p_program_skema_pendanaan,
      updated_at = now()
  where id = any(p_activity_ids);

  get diagnostics v_updated_count = row_count;
  updated_activity_count := v_updated_count;
  updated_account_count := v_account_count;
  return next;
end;
$$;


ALTER FUNCTION public.admin_bulk_update_activity_funding(p_activity_ids uuid[], p_kategori_pendanaan text, p_unit_pengampu_difa text, p_program_skema_pendanaan text) OWNER TO postgres;

--
-- Name: create_monthly_rows(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.create_monthly_rows() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  insert into public.monthly_reports (activity_id, bulan)
  select new.id, generate_series(1, 12);
  return new;
end;
$$;


ALTER FUNCTION public.create_monthly_rows() OWNER TO postgres;

--
-- Name: get_available_logbook_years(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.get_available_logbook_years() RETURNS integer[]
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public', 'pg_temp'
    AS $$
declare years integer[];
begin
  if not exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  ) then
    raise exception 'Hanya admin yang dapat melihat pilihan tahun admin.';
  end if;

  select coalesce(array_agg(distinct year_value order by year_value), '{}'::integer[])
  into years
  from public.activities a
  cross join lateral generate_series(
    extract(year from a.bulan_mulai_pelaksanaan)::integer,
    extract(year from a.bulan_selesai_pelaksanaan)::integer
  ) as generated(year_value)
  where year_value between 2000 and 2100;

  return years;
end;
$$;


ALTER FUNCTION public.get_available_logbook_years() OWNER TO postgres;

--
-- Name: get_completion_leaderboard(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.get_completion_leaderboard() RETURNS TABLE(nama text, pr text, persen integer)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  with due_rows as (
    select mr.*, a.owner_id, a.tahun_pelaksanaan
    from monthly_reports mr
    join activities a on a.id = mr.activity_id
    where a.tahun_pelaksanaan < extract(year from now())::int
       or (a.tahun_pelaksanaan = extract(year from now())::int
           and mr.bulan <= extract(month from now())::int)
  ),
  scored as (
    select
      dr.owner_id,
      (
        (case when nullif(trim(dr.uraian), '') is not null then 15 else 0 end) +
        (case when exists (
          select 1 from support_files sf
          where sf.monthly_report_id = dr.id and sf.kategori = 'aktivitas'
        ) then 15 else 0 end) +
        (case when nullif(trim(dr.output_jenis), '') is not null then 15 else 0 end) +
        (case when nullif(trim(dr.output_judul), '') is not null then 15 else 0 end) +
        (case when nullif(trim(dr.output_status), '') is not null
                   and dr.output_status <> 'Belum Mulai' then 15 else 0 end) +
        (case when dr.output_capaian > 0 then 10 else 0 end) +
        (case when exists (
          select 1 from support_files sf
          where sf.monthly_report_id = dr.id and sf.kategori = 'output'
        ) then 15 else 0 end)
      ) as row_score
    from due_rows dr
  )
  select
    p.full_name as nama,
    coalesce(ukc.kode, p.unit_kerja, '-') as pr,
    coalesce(round(avg(s.row_score))::int, 0) as persen
  from profiles p
  left join scored s on s.owner_id = p.id
  left join (values
    ('Pusat Riset Antariksa', 'PRA'),
    ('Pusat Riset Teknologi Penerbangan', 'PRTP'),
    ('Pusat Riset Teknologi Satelit', 'PRTS'),
    ('Pusat Riset Teknologi Roket', 'PRTR')
  ) as ukc(nama_lengkap, kode) on ukc.nama_lengkap = p.unit_kerja
  where p.role = 'researcher'
  group by p.id, p.full_name, ukc.kode, p.unit_kerja
  order by p.full_name;
$$;


ALTER FUNCTION public.get_completion_leaderboard() OWNER TO postgres;

--
-- Name: get_completion_leaderboard(integer); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.get_completion_leaderboard(p_year integer) RETURNS TABLE(nama text, pr text, persen integer)
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'public', 'pg_temp'
    AS $$
begin
  if p_year is null or p_year < 2000 or p_year > 2100 then
    raise exception 'Tahun leaderboard tidak valid.';
  end if;

  return query
  with due_rows as (
    select
      mr.id,
      mr.bulan,
      mr.uraian,
      mr.output_jenis,
      mr.output_judul,
      mr.output_status,
      mr.output_capaian,
      a.owner_id as activity_owner_id
    from public.monthly_reports mr
    join public.activities a on a.id = mr.activity_id
    where a.tahun_pelaksanaan = p_year
      and (
        p_year < extract(year from now())::integer
        or mr.bulan <= extract(month from now())::integer
      )
  ),
  scored as (
    select
      dr.activity_owner_id,
      (
        (case when nullif(trim(dr.uraian), '') is not null then 15 else 0 end) +
        (case when exists (
          select 1 from public.support_files sf
          where sf.monthly_report_id = dr.id and sf.kategori = 'aktivitas'
        ) then 15 else 0 end) +
        (case when nullif(trim(dr.output_jenis), '') is not null then 15 else 0 end) +
        (case when nullif(trim(dr.output_judul), '') is not null then 15 else 0 end) +
        (case when nullif(trim(dr.output_status), '') is not null
                   and dr.output_status <> 'Belum Mulai' then 15 else 0 end) +
        (case when dr.output_capaian > 0 then 10 else 0 end) +
        (case when exists (
          select 1 from public.support_files sf
          where sf.monthly_report_id = dr.id and sf.kategori = 'output'
        ) then 15 else 0 end)
      ) as row_score
    from due_rows dr
  )
  select
    p.full_name::text as nama,
    coalesce(ukc.kode, p.unit_kerja, '-')::text as pr,
    coalesce(round(avg(s.row_score))::integer, 0) as persen
  from public.profiles p
  left join scored s on s.activity_owner_id = p.id
  left join (values
    ('Pusat Riset Antariksa', 'PRA'),
    ('Pusat Riset Teknologi Penerbangan', 'PRTP'),
    ('Pusat Riset Teknologi Satelit', 'PRTS'),
    ('Pusat Riset Teknologi Roket', 'PRTR')
  ) as ukc(nama_lengkap, kode) on ukc.nama_lengkap = p.unit_kerja
  where p.role = 'researcher'
  group by p.id, p.full_name, ukc.kode, p.unit_kerja
  order by p.full_name;
end;
$$;


ALTER FUNCTION public.get_completion_leaderboard(p_year integer) OWNER TO postgres;

--
-- Name: get_database_size_bytes(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.get_database_size_bytes() RETURNS bigint
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select pg_catalog.pg_database_size(pg_catalog.current_database());
$$;


ALTER FUNCTION public.get_database_size_bytes() OWNER TO postgres;

--
-- Name: get_triwulan_dashboard(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.get_triwulan_dashboard() RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
declare
  current_year int := extract(year from now())::int;
  pr_list text[] := array['PRA','PRTR','PRTS','PRTP'];
  pr_names text[] := array['Pusat Riset Antariksa','Pusat Riset Teknologi Roket','Pusat Riset Teknologi Satelit','Pusat Riset Teknologi Penerbangan'];
  cat_keys text[] := array['publikasi','purwarupa','ki','model','paten','hakCipta'];
  cat_jenis text[] := array['Publikasi','Purwarupa','KI (Kekayaan Intelektual)','Model','Paten','Hak Cipta'];
  quarters text[] := array['I','II','III','IV'];
  quarter_end_month int[] := array[3,6,9,12];
  result jsonb;
  kategori_json jsonb;
  triwulan_json jsonb := '{}'::jsonb;
  q_idx int; q text; end_month int;
  pr_json jsonb; pr_idx int; pr_code text; pr_name text;
  nilai_json jsonb; tvr_json jsonb;
  cat_idx int; cat_key text; cat_jenis_val text;
  target_val numeric; realisasi_val numeric;
  metrics_items jsonb;
  org_target_pub numeric; org_target_prw numeric; org_target_ki numeric;
  ketua_target int; ketua_real int;
  komposisi_total numeric; komposisi_json jsonb;
  org_purwarupa numeric; org_publikasi numeric; org_ki numeric;
begin
  kategori_json := '[
    {"key":"publikasi","label":"Publikasi","from":"#f25c5c","to":"#ffb5b5"},
    {"key":"purwarupa","label":"Purwarupa","from":"#4a9dff","to":"#b5d8ff"},
    {"key":"ki","label":"KI","from":"#5b21d6","to":"#b39cff"},
    {"key":"model","label":"Model","from":"#ffb020","to":"#ffe0a3"},
    {"key":"paten","label":"Paten","from":"#6fdc8f","to":"#d6fbe1"},
    {"key":"hakCipta","label":"Hak Cipta","from":"#7d7979","to":"#d2cfcf"}
  ]'::jsonb;

  for q_idx in 1..4 loop
    q := quarters[q_idx];
    end_month := quarter_end_month[q_idx];
    pr_json := '[]'::jsonb;
    org_purwarupa := 0; org_publikasi := 0; org_ki := 0;

    for pr_idx in 1..4 loop
      pr_code := pr_list[pr_idx];
      pr_name := pr_names[pr_idx];
      nilai_json := '{}'::jsonb;
      tvr_json := '{}'::jsonb;

      for cat_idx in 1..6 loop
        cat_key := cat_keys[cat_idx];
        cat_jenis_val := cat_jenis[cat_idx];

        select coalesce(sum(t.jumlah), 0) into target_val
        from target_outputs t
        join activities a on a.id = t.activity_id
        join profiles p on p.id = a.owner_id
        where p.unit_kerja = pr_name and t.jenis = cat_jenis_val;

        select count(*) into realisasi_val
        from (
          select distinct on (a.id) a.id, mr.output_status
          from activities a
          join profiles p on p.id = a.owner_id
          join monthly_reports mr on mr.activity_id = a.id
          where p.unit_kerja = pr_name
            and mr.bulan <= end_month
            and mr.output_jenis = cat_jenis_val
          order by a.id, mr.bulan desc
        ) latest
        where
          (cat_key in ('purwarupa','model') and (lower(latest.output_status) like '%pengujian%' or lower(latest.output_status) like '%selesai uji%'))
          or (cat_key = 'publikasi' and (lower(latest.output_status) like '%accepted%' or lower(latest.output_status) like '%published%'))
          or (cat_key = 'ki' and (lower(latest.output_status) like '%granted%' or lower(latest.output_status) like '%diberi%'))
          or (cat_key in ('paten','hakCipta') and lower(latest.output_status) like '%selesai%');

        nilai_json := nilai_json || jsonb_build_object(cat_key, realisasi_val);

        if cat_key in ('publikasi','purwarupa','ki') then
          tvr_json := tvr_json || jsonb_build_object(cat_key, jsonb_build_object('target', target_val, 'realisasi', realisasi_val));
        end if;
      end loop;

      pr_json := pr_json || jsonb_build_array(jsonb_build_object(
        'nama', pr_code, 'nilai', nilai_json, 'targetVsRealisasi', tvr_json
      ));

      org_purwarupa := org_purwarupa + coalesce((nilai_json->>'purwarupa')::numeric, 0);
      org_publikasi := org_publikasi + coalesce((nilai_json->>'publikasi')::numeric, 0);
      org_ki := org_ki + coalesce((nilai_json->>'ki')::numeric, 0);
    end loop;

    select coalesce(sum(jumlah), 0) into org_target_pub from target_outputs where jenis = 'Publikasi';
    select coalesce(sum(jumlah), 0) into org_target_prw from target_outputs where jenis = 'Purwarupa';
    select coalesce(sum(jumlah), 0) into org_target_ki from target_outputs where jenis = 'KI (Kekayaan Intelektual)';

    select count(*) into ketua_target from profiles where role = 'researcher';

    select count(distinct a.owner_id) into ketua_real
    from activities a
    join monthly_reports mr on mr.activity_id = a.id
    where mr.bulan <= end_month
      and (
        nullif(trim(mr.uraian), '') is not null
        or nullif(trim(mr.output_jenis), '') is not null
        or mr.output_capaian > 0
      );

    metrics_items := jsonb_build_array(
      jsonb_build_object('key','ketuaTim','title','Ketua Tim','color','#ffb322','target',ketua_target,'realisasi',ketua_real),
      jsonb_build_object('key','publikasi','title','Publikasi','color','#f85a5a','target',org_target_pub,'realisasi',org_publikasi),
      jsonb_build_object('key','purwarupa','title','Purwarupa','color','#4195ff','target',org_target_prw,'realisasi',org_purwarupa),
      jsonb_build_object('key','ki','title','KI','color','#5b21cd','target',org_target_ki,'realisasi',org_ki)
    );

    komposisi_total := org_purwarupa + org_publikasi + org_ki;
    if komposisi_total = 0 then komposisi_total := 1; end if;

    komposisi_json := jsonb_build_array(
      jsonb_build_object('kategori','purwarupa','value', round((org_purwarupa / komposisi_total * 100)::numeric, 1)),
      jsonb_build_object('kategori','publikasi','value', round((org_publikasi / komposisi_total * 100)::numeric, 1)),
      jsonb_build_object('kategori','ki','value', round((org_ki / komposisi_total * 100)::numeric, 1))
    );

    triwulan_json := triwulan_json || jsonb_build_object(q, jsonb_build_object(
      'metrics', jsonb_build_object('total', 5, 'items', metrics_items),
      'pusatRiset', pr_json,
      'orpa', jsonb_build_object('chartMax', 30, 'komposisi', komposisi_json)
    ));
  end loop;

  result := jsonb_build_object('kategori', kategori_json, 'triwulan', triwulan_json);
  return result;
end;
$$;


ALTER FUNCTION public.get_triwulan_dashboard() OWNER TO postgres;

--
-- Name: get_triwulan_dashboard(integer); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.get_triwulan_dashboard(p_year integer) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'public', 'pg_temp'
    AS $_$
declare
  quarters text[] := array['I','II','III','IV'];
  quarter_end_month integer[] := array[3,6,9,12];
  result jsonb;
  kategori_json jsonb;
  triwulan_json jsonb := '{}'::jsonb;
  q_idx integer;
  q text;
  end_month integer;
  pr_json jsonb;
  program_json jsonb;
  metrics_items jsonb;
  org_target_pub numeric;
  org_target_prw numeric;
  org_target_ki numeric;
  ketua_target integer;
  ketua_real integer;
  komposisi_total numeric;
  komposisi_json jsonb;
  org_purwarupa numeric;
  org_publikasi numeric;
  org_ki numeric;
  chart_max integer;
  dropdown_settings jsonb;
begin
  if p_year is null or p_year < 2000 or p_year > 2100 then
    raise exception 'Tahun dashboard tidak valid.';
  end if;

  if to_regclass('public.logbook_dropdown_settings') is not null then
    execute
      'select settings from public.logbook_dropdown_settings where id = $1'
      into dropdown_settings
      using 'global';
  end if;

  kategori_json := '[
    {"key":"publikasi","label":"Publikasi","from":"#f25c5c","to":"#ffb5b5"},
    {"key":"purwarupa","label":"Purwarupa","from":"#4a9dff","to":"#b5d8ff"},
    {"key":"ki","label":"KI","from":"#5b21d6","to":"#b39cff"},
    {"key":"model","label":"Model","from":"#ffb020","to":"#ffe0a3"},
    {"key":"paten","label":"Paten","from":"#6fdc8f","to":"#d6fbe1"},
    {"key":"hakCipta","label":"Hak Cipta","from":"#7d7979","to":"#d2cfcf"}
  ]'::jsonb;

  with target_rows as (
    select
      coalesce(case lower(trim(t.jenis))
        when 'publikasi' then 'publikasi'
        when 'purwarupa' then 'purwarupa'
        when 'ki' then 'ki'
        when 'ki (kekayaan intelektual)' then 'ki'
        when 'kekayaan intelektual' then 'ki'
        when 'model' then 'model'
        when 'paten' then 'paten'
        when 'hak cipta' then 'hakCipta'
        else null
      end, target_type.category_key) as kategori,
      t.jumlah
    from public.target_outputs t
    join public.activities a on a.id = t.activity_id
    left join lateral (
      select
        case opt.item->>'id'
          when 'target-output-1' then 'purwarupa'
          when 'target-output-2' then 'model'
          when 'target-output-3' then 'publikasi'
          when 'target-output-4' then 'ki'
          when 'target-output-5' then 'paten'
          when 'target-output-6' then 'hakCipta'
          else null
        end as category_key
      from jsonb_array_elements(
        case
          when jsonb_typeof(dropdown_settings->'targetOutputOptions') = 'array'
            then dropdown_settings->'targetOutputOptions'
          else '[]'::jsonb
        end
      ) as opt(item)
      where lower(trim(opt.item->>'name')) = lower(trim(t.jenis))
      limit 1
    ) target_type on true
    where a.tahun_pelaksanaan = p_year
  )
  select
    coalesce(sum(jumlah) filter (where kategori = 'publikasi'), 0),
    coalesce(sum(jumlah) filter (where kategori = 'purwarupa'), 0),
    coalesce(sum(jumlah) filter (where kategori = 'ki'), 0)
  into org_target_pub, org_target_prw, org_target_ki
  from target_rows;

  select count(distinct a.owner_id)
  into ketua_target
  from public.activities a
  join public.profiles p on p.id = a.owner_id
  where a.tahun_pelaksanaan = p_year
    and p.role = 'researcher';

  for q_idx in 1..4 loop
    q := quarters[q_idx];
    end_month := quarter_end_month[q_idx];

    with centers(pr_code, pr_name, ord) as (
      values
        ('PRA', 'Pusat Riset Antariksa', 1),
        ('PRTR', 'Pusat Riset Teknologi Roket', 2),
        ('PRTS', 'Pusat Riset Teknologi Satelit', 3),
        ('PRTP', 'Pusat Riset Teknologi Penerbangan', 4)
    ),
    categories(category_key) as (
      values
        ('publikasi'),
        ('purwarupa'),
        ('ki'),
        ('model'),
        ('paten'),
        ('hakCipta')
    ),
    programs(program_key) as (
      values ('RIIM'), ('PRIS')
    ),
    configured_output_types as (
      select
        lower(trim(output_type.item->>'name')) as type_name,
        case output_type.item->>'id'
          when 'logbook-output-1' then 'purwarupa'
          when 'logbook-output-2' then 'model'
          when 'logbook-output-3' then 'publikasi'
          when 'logbook-output-4' then 'ki'
          when 'logbook-output-5' then 'paten'
          when 'logbook-output-6' then 'hakCipta'
          else null
        end as category_key,
        case
          when jsonb_typeof(output_type.item->'statuses') = 'array'
            then output_type.item->'statuses'
          else '[]'::jsonb
        end as statuses
      from jsonb_array_elements(
        case
          when jsonb_typeof(dropdown_settings->'outputTypes') = 'array'
            then dropdown_settings->'outputTypes'
          else '[]'::jsonb
        end
      ) as output_type(item)
    ),
    configured_final_statuses as (
      select
        output_type.category_key,
        lower(trim(status.item->>'name')) as status_name
      from configured_output_types output_type
      cross join lateral jsonb_array_elements(output_type.statuses)
        with ordinality as status(item, ord)
      where output_type.category_key is not null
        and status.ord = jsonb_array_length(output_type.statuses)
    ),
    activity_scope as (
      select
        a.id,
        a.owner_id,
        c.pr_code,
        case
          when upper(trim(coalesce(a.program_skema_pendanaan, ''))) like 'RIIM%' then 'RIIM'
          when upper(trim(coalesce(a.program_skema_pendanaan, ''))) like 'PRIS%' then 'PRIS'
          else null
        end as program_key
      from public.activities a
      join public.profiles p on p.id = a.owner_id
      left join centers c on c.pr_name = p.unit_kerja
      where a.tahun_pelaksanaan = p_year
    ),
    target_by_center as (
      select
        s.pr_code,
        coalesce(case lower(trim(t.jenis))
          when 'publikasi' then 'publikasi'
          when 'purwarupa' then 'purwarupa'
          when 'ki' then 'ki'
          when 'ki (kekayaan intelektual)' then 'ki'
          when 'kekayaan intelektual' then 'ki'
          when 'model' then 'model'
          when 'paten' then 'paten'
          when 'hak cipta' then 'hakCipta'
          else null
        end, target_type.category_key) as category_key,
        sum(t.jumlah)::numeric as target
      from activity_scope s
      join public.target_outputs t on t.activity_id = s.id
      left join lateral (
        select
          case opt.item->>'id'
            when 'target-output-1' then 'purwarupa'
            when 'target-output-2' then 'model'
            when 'target-output-3' then 'publikasi'
            when 'target-output-4' then 'ki'
            when 'target-output-5' then 'paten'
            when 'target-output-6' then 'hakCipta'
            else null
          end as category_key
        from jsonb_array_elements(
          case
            when jsonb_typeof(dropdown_settings->'targetOutputOptions') = 'array'
              then dropdown_settings->'targetOutputOptions'
            else '[]'::jsonb
          end
        ) as opt(item)
        where lower(trim(opt.item->>'name')) = lower(trim(t.jenis))
        limit 1
      ) target_type on true
      where s.pr_code is not null
      group by 1, 2
    ),
    output_rows as (
      select
        s.id as activity_id,
        s.pr_code,
        s.program_key,
        mr.id as report_id,
        mr.bulan,
        coalesce(mro.urutan, 0) as output_slot,
        case when mro.id is null then mr.output_jenis else mro.jenis end as jenis,
        case when mro.id is null then mr.output_status else mro.status end as status
      from activity_scope s
      join public.monthly_reports mr on mr.activity_id = s.id
      left join public.monthly_report_outputs mro on mro.monthly_report_id = mr.id
      where s.pr_code is not null
        and mr.bulan <= end_month
        and (
          mro.id is not null
          or not exists (
            select 1
            from public.monthly_report_outputs existing
            where existing.monthly_report_id = mr.id
          )
        )
    ),
    classified_outputs as (
      select
        output_rows.*,
        coalesce(case lower(trim(coalesce(jenis, '')))
          when 'publikasi' then 'publikasi'
          when 'purwarupa' then 'purwarupa'
          when 'ki' then 'ki'
          when 'ki (kekayaan intelektual)' then 'ki'
          when 'kekayaan intelektual' then 'ki'
          when 'model' then 'model'
          when 'paten' then 'paten'
          when 'hak cipta' then 'hakCipta'
          else null
        end, output_type.category_key) as category_key
      from output_rows
      left join configured_output_types output_type
        on output_type.type_name = lower(trim(coalesce(output_rows.jenis, '')))
    ),
    latest_outputs as (
      select distinct on (activity_id, output_slot)
        activity_id,
        pr_code,
        program_key,
        category_key,
        status
      from classified_outputs
      where category_key is not null
      order by activity_id, output_slot, bulan desc, report_id desc
    ),
    completed_outputs as (
      select *
      from latest_outputs
      where
        (
          category_key in ('purwarupa', 'model')
          and (
            lower(coalesce(status, '')) like '%pengujian%'
            or lower(coalesce(status, '')) like '%selesai uji%'
          )
        )
        or (
          category_key = 'publikasi'
          and (
            lower(coalesce(status, '')) like '%accepted%'
            or lower(coalesce(status, '')) like '%published%'
          )
        )
        or (
          category_key = 'ki'
          and (
            lower(coalesce(status, '')) like '%granted%'
            or lower(coalesce(status, '')) like '%diberi%'
          )
        )
        or (
          category_key in ('paten', 'hakCipta')
          and (
            lower(coalesce(status, '')) like '%selesai%'
            or lower(coalesce(status, '')) like '%granted%'
            or lower(coalesce(status, '')) like '%diberi%'
          )
        )
        or exists (
          select 1
          from configured_final_statuses final_status
          where final_status.category_key = latest_outputs.category_key
            and final_status.status_name = lower(trim(coalesce(latest_outputs.status, '')))
        )
    ),
    actual_by_center as (
      select pr_code, category_key, count(*)::numeric as realisasi
      from completed_outputs
      group by pr_code, category_key
    ),
    actual_by_program as (
      select program_key, category_key, count(*)::numeric as realisasi
      from completed_outputs
      where program_key in ('RIIM', 'PRIS')
      group by program_key, category_key
    ),
    center_data as (
      select
        c.pr_code,
        c.ord,
        cat.category_key,
        coalesce(t.target, 0)::numeric as target,
        coalesce(r.realisasi, 0)::numeric as realisasi
      from centers c
      cross join categories cat
      left join target_by_center t
        on t.pr_code = c.pr_code and t.category_key = cat.category_key
      left join actual_by_center r
        on r.pr_code = c.pr_code and r.category_key = cat.category_key
    ),
    center_metrics as (
      select
        pr_code,
        ord,
        jsonb_object_agg(category_key, realisasi) as nilai,
        jsonb_object_agg(
          category_key,
          jsonb_build_object('target', target, 'realisasi', realisasi)
        ) filter (where category_key in ('publikasi', 'purwarupa', 'ki')) as target_vs_realisasi
      from center_data
      group by pr_code, ord
    ),
    program_data as (
      select
        p.program_key,
        cat.category_key,
        coalesce(r.realisasi, 0)::numeric as realisasi
      from programs p
      cross join categories cat
      left join actual_by_program r
        on r.program_key = p.program_key and r.category_key = cat.category_key
    ),
    program_metrics as (
      select program_key, jsonb_object_agg(category_key, realisasi) as nilai
      from program_data
      group by program_key
    )
    select
      coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'nama', pr_code,
            'nilai', nilai,
            'targetVsRealisasi', target_vs_realisasi
          )
          order by ord
        )
        from center_metrics
      ), '[]'::jsonb),
      coalesce((
        select jsonb_object_agg(program_key, nilai)
        from program_metrics
      ), '{}'::jsonb),
      coalesce((
        select sum(realisasi) from actual_by_center where category_key = 'purwarupa'
      ), 0),
      coalesce((
        select sum(realisasi) from actual_by_center where category_key = 'publikasi'
      ), 0),
      coalesce((
        select sum(realisasi) from actual_by_center where category_key = 'ki'
      ), 0),
      greatest(
        10,
        ceil(coalesce((
          select max(greatest(target, realisasi))
          from center_data
          where category_key in ('publikasi', 'purwarupa', 'ki')
        ), 0) / 10) * 10
      )::integer
    into pr_json, program_json, org_purwarupa, org_publikasi, org_ki, chart_max;

    select count(distinct a.owner_id)
    into ketua_real
    from public.activities a
    join public.monthly_reports mr on mr.activity_id = a.id
    where a.tahun_pelaksanaan = p_year
      and mr.bulan <= end_month
      and (
        nullif(trim(mr.uraian), '') is not null
        or exists (
          select 1
          from public.monthly_report_outputs mro
          where mro.monthly_report_id = mr.id
            and (
              nullif(trim(mro.jenis), '') is not null
              or nullif(trim(mro.judul), '') is not null
              or (nullif(trim(mro.status), '') is not null and mro.status <> 'Belum Mulai')
              or mro.capaian > 0
            )
        )
        or (
          not exists (
            select 1
            from public.monthly_report_outputs mro
            where mro.monthly_report_id = mr.id
          )
          and (
            nullif(trim(mr.output_jenis), '') is not null
            or mr.output_capaian > 0
          )
        )
      );

    metrics_items := jsonb_build_array(
      jsonb_build_object('key','ketuaTim','title','Ketua Tim','color','#ffb322','target',ketua_target,'realisasi',ketua_real),
      jsonb_build_object('key','publikasi','title','Publikasi','color','#f85a5a','target',org_target_pub,'realisasi',org_publikasi),
      jsonb_build_object('key','purwarupa','title','Purwarupa','color','#4195ff','target',org_target_prw,'realisasi',org_purwarupa),
      jsonb_build_object('key','ki','title','KI','color','#5b21cd','target',org_target_ki,'realisasi',org_ki)
    );

    komposisi_total := org_purwarupa + org_publikasi + org_ki;
    if komposisi_total = 0 then
      komposisi_total := 1;
    end if;

    komposisi_json := jsonb_build_array(
      jsonb_build_object('kategori','purwarupa','value',round((org_purwarupa / komposisi_total * 100)::numeric, 1)),
      jsonb_build_object('kategori','publikasi','value',round((org_publikasi / komposisi_total * 100)::numeric, 1)),
      jsonb_build_object('kategori','ki','value',round((org_ki / komposisi_total * 100)::numeric, 1))
    );

    triwulan_json := triwulan_json || jsonb_build_object(q, jsonb_build_object(
      'metrics', jsonb_build_object('total', 5, 'items', metrics_items),
      'pusatRiset', pr_json,
      'programRealisasi', program_json,
      'orpa', jsonb_build_object('chartMax', chart_max, 'komposisi', komposisi_json)
    ));
  end loop;

  result := jsonb_build_object('kategori', kategori_json, 'triwulan', triwulan_json);
  return result;
end;
$_$;


ALTER FUNCTION public.get_triwulan_dashboard(p_year integer) OWNER TO postgres;

--
-- Name: handle_new_user(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.handle_new_user() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, new.raw_user_meta_data->>'full_name');
  return new;
end;
$$;


ALTER FUNCTION public.handle_new_user() OWNER TO postgres;

--
-- Name: is_admin(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.is_admin() RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select exists (
    select 1 from profiles where id = auth.uid() and role = 'admin'
  );
$$;


ALTER FUNCTION public.is_admin() OWNER TO postgres;

--
-- Name: owns_activity(uuid); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.owns_activity(act_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select exists (
    select 1 from public.activities
    where id = act_id and owner_id = auth.uid()
  );
$$;


ALTER FUNCTION public.owns_activity(act_id uuid) OWNER TO postgres;

--
-- Name: owns_report(uuid); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.owns_report(rep_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  select exists (
    select 1 from public.monthly_reports m
    join public.activities a on a.id = m.activity_id
    where m.id = rep_id and a.owner_id = auth.uid()
  );
$$;


ALTER FUNCTION public.owns_report(rep_id uuid) OWNER TO postgres;

--
-- Name: ping(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.ping() RETURNS text
    LANGUAGE sql STABLE
    AS $$
  select 'ok'::text;
$$;


ALTER FUNCTION public.ping() OWNER TO postgres;

--
-- Name: prevent_role_change(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.prevent_role_change() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  if new.role is distinct from old.role
     and auth.uid() is not null
     and not public.is_admin() then
    raise exception 'Role tidak boleh diubah sendiri';
  end if;
  return new;
end;
$$;


ALTER FUNCTION public.prevent_role_change() OWNER TO postgres;

--
-- Name: set_activity_execution_period_defaults(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.set_activity_execution_period_defaults() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
begin
  if new.bulan_mulai_pelaksanaan is null then
    new.bulan_mulai_pelaksanaan := make_date(new.tahun_pelaksanaan, 1, 1);
  end if;
  if new.bulan_selesai_pelaksanaan is null then
    new.bulan_selesai_pelaksanaan := make_date(new.tahun_pelaksanaan, 12, 1);
  end if;
  return new;
end;
$$;


ALTER FUNCTION public.set_activity_execution_period_defaults() OWNER TO postgres;

--
-- Name: set_global_logbook_years(integer[]); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.set_global_logbook_years(p_years integer[]) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public', 'pg_temp'
    AS $$
begin
  if not exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  ) then
    raise exception 'Hanya admin yang dapat mengatur tahun logbook.';
  end if;

  if p_years is null or exists (
    select 1 from unnest(p_years) as years(value)
    where value is null or value < 2000 or value > 2100
  ) then
    raise exception 'Daftar tahun logbook tidak valid.';
  end if;

  update public.logbook_year_settings
  set global_years = array(
          select distinct value
          from unnest(p_years) as years(value)
          order by value
      ),
      updated_at = now()
  where id = true;

  update public.profiles
  set visible_logbook_years = null
  where role = 'researcher';
end;
$$;


ALTER FUNCTION public.set_global_logbook_years(p_years integer[]) OWNER TO postgres;

--
-- Name: set_monthly_report_owner(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.set_monthly_report_owner() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  SELECT owner_id INTO NEW.owner_id FROM activities WHERE id = NEW.activity_id;
  RETURN NEW;
END;
$$;


ALTER FUNCTION public.set_monthly_report_owner() OWNER TO postgres;

--
-- Name: set_monthly_report_year_from_activity(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.set_monthly_report_year_from_activity() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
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


ALTER FUNCTION public.set_monthly_report_year_from_activity() OWNER TO postgres;

--
-- Name: set_mro_owner(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.set_mro_owner() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  SELECT owner_id INTO NEW.owner_id FROM monthly_reports WHERE id = NEW.monthly_report_id;
  RETURN NEW;
END;
$$;


ALTER FUNCTION public.set_mro_owner() OWNER TO postgres;

--
-- Name: set_researcher_logbook_years(uuid, integer[]); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.set_researcher_logbook_years(p_researcher_id uuid, p_years integer[]) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public', 'pg_temp'
    AS $$
begin
  if not exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  ) then
    raise exception 'Hanya admin yang dapat mengatur tahun logbook.';
  end if;

  if p_years is not null and exists (
    select 1 from unnest(p_years) as years(value)
    where value is null or value < 2000 or value > 2100
  ) then
    raise exception 'Daftar tahun logbook tidak valid.';
  end if;

  update public.profiles
  set visible_logbook_years = case
        when p_years is null then null
        else array(
          select distinct value
          from unnest(p_years) as years(value)
          order by value
        )
      end
  where id = p_researcher_id and role = 'researcher';

  if not found then
    raise exception 'Akun periset tidak ditemukan.';
  end if;
end;
$$;


ALTER FUNCTION public.set_researcher_logbook_years(p_researcher_id uuid, p_years integer[]) OWNER TO postgres;

--
-- Name: set_support_file_owner(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.set_support_file_owner() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  SELECT owner_id INTO NEW.owner_id FROM monthly_report_outputs WHERE id = NEW.monthly_report_output_id;
  RETURN NEW;
END;
$$;


ALTER FUNCTION public.set_support_file_owner() OWNER TO postgres;

--
-- Name: set_updated_at(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.set_updated_at() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin new.updated_at = now(); return new; end;
$$;


ALTER FUNCTION public.set_updated_at() OWNER TO postgres;

--
-- Name: sync_rekappendanaan(jsonb); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.sync_rekappendanaan(p_rows jsonb) RETURNS void
    LANGUAGE plpgsql
    SET search_path TO 'public', 'pg_temp'
    AS $$
begin
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then
    raise exception 'Data rekap pendanaan harus berupa array.';
  end if;

  if not exists (
    select 1
    from public.profiles
    where profiles.id = auth.uid()
      and profiles.role = 'admin'
  ) then
    raise exception 'Hanya admin yang dapat mengubah rekap pendanaan.';
  end if;

  insert into public.rekappendanaan (
    id, skema, jenis, ketua, judul, pusat_riset, jangka_bulan, dana,
    nomor_sk, tanggal_sk, status, keterangan, link, link_label, urutan
  )
  select
    incoming.id, incoming.skema, incoming.jenis, incoming.ketua,
    incoming.judul, incoming.pusat_riset, incoming.jangka_bulan,
    incoming.dana, incoming.nomor_sk, incoming.tanggal_sk,
    incoming.status, incoming.keterangan, incoming.link,
    incoming.link_label, incoming.urutan
  from jsonb_to_recordset(p_rows) as incoming (
    id uuid,
    skema text,
    jenis text,
    ketua text,
    judul text,
    pusat_riset text,
    jangka_bulan integer,
    dana jsonb,
    nomor_sk text,
    tanggal_sk text,
    status text,
    keterangan text,
    link text,
    link_label text,
    urutan integer
  )
  on conflict (id) do update set
    skema = excluded.skema,
    jenis = excluded.jenis,
    ketua = excluded.ketua,
    judul = excluded.judul,
    pusat_riset = excluded.pusat_riset,
    jangka_bulan = excluded.jangka_bulan,
    dana = excluded.dana,
    nomor_sk = excluded.nomor_sk,
    tanggal_sk = excluded.tanggal_sk,
    status = excluded.status,
    keterangan = excluded.keterangan,
    link = excluded.link,
    link_label = excluded.link_label,
    urutan = excluded.urutan,
    updated_at = now();

  delete from public.rekappendanaan as existing_row
  where not exists (
    select 1
    from jsonb_to_recordset(p_rows) as incoming(id uuid)
    where incoming.id = existing_row.id
  );
end;
$$;


ALTER FUNCTION public.sync_rekappendanaan(p_rows jsonb) OWNER TO postgres;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: activities; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.activities (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    owner_id uuid DEFAULT auth.uid() NOT NULL,
    nama_ketua text NOT NULL,
    unit_kerja text,
    satuan_kerja text,
    judul_aktivitas text NOT NULL,
    tahun_pelaksanaan integer NOT NULL,
    progres_total numeric(5,2) DEFAULT 0 NOT NULL,
    progres_keterangan text,
    status_pelaksanaan text DEFAULT 'Persiapan'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    kategori_pendanaan text DEFAULT 'Rupiah Murni'::text NOT NULL,
    judul_kontrak text DEFAULT ''::text NOT NULL,
    target_penerimaan numeric(18,2) DEFAULT 0 NOT NULL,
    target_penggunaan numeric(18,2) DEFAULT 0 NOT NULL,
    banyak_termin integer DEFAULT 0 NOT NULL,
    status_kontrak text DEFAULT ''::text NOT NULL,
    unit_pengampu_difa text DEFAULT ''::text NOT NULL,
    program_skema_pendanaan text DEFAULT ''::text NOT NULL,
    bulan_mulai_pelaksanaan date NOT NULL,
    bulan_selesai_pelaksanaan date NOT NULL,
    CONSTRAINT activities_execution_period_valid CHECK ((bulan_mulai_pelaksanaan <= bulan_selesai_pelaksanaan)),
    CONSTRAINT activities_kategori_pendanaan_check CHECK ((kategori_pendanaan = ANY (ARRAY['Rupiah Murni'::text, 'PNBP'::text]))),
    CONSTRAINT activities_program_skema_pendanaan_check CHECK ((program_skema_pendanaan = ANY (ARRAY['RIIM'::text, 'PRIS'::text, 'Hibah'::text, 'SBKU'::text, ''::text]))),
    CONSTRAINT activities_progres_total_check CHECK (((progres_total >= (0)::numeric) AND (progres_total <= (100)::numeric))),
    CONSTRAINT activities_tahun_pelaksanaan_check CHECK (((tahun_pelaksanaan >= 2000) AND (tahun_pelaksanaan <= 2100))),
    CONSTRAINT activities_unit_pengampu_difa_check CHECK ((unit_pengampu_difa = ANY (ARRAY['ORPA'::text, 'DFRI'::text, ''::text])))
);


ALTER TABLE public.activities OWNER TO postgres;

--
-- Name: agendas; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.agendas (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    tanggal date NOT NULL,
    waktu time without time zone NOT NULL,
    nama text NOT NULL,
    tempat text DEFAULT ''::text NOT NULL,
    zoom_link text DEFAULT ''::text NOT NULL,
    deskripsi text DEFAULT ''::text NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.agendas OWNER TO postgres;

--
-- Name: anggota_kelompok; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.anggota_kelompok (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    kelompok_id uuid NOT NULL,
    nama text NOT NULL,
    nip text DEFAULT ''::text NOT NULL,
    keterangan text DEFAULT 'Anggota'::text NOT NULL,
    jabatan text DEFAULT ''::text NOT NULL,
    urutan integer DEFAULT 0 NOT NULL
);


ALTER TABLE public.anggota_kelompok OWNER TO postgres;

--
-- Name: kelompok_riset; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.kelompok_riset (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    pusat_riset_id uuid NOT NULL,
    nama text NOT NULL,
    urutan integer DEFAULT 0 NOT NULL
);


ALTER TABLE public.kelompok_riset OWNER TO postgres;

--
-- Name: kelompok_riset_data; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.kelompok_riset_data (
    id smallint DEFAULT 1 NOT NULL,
    data jsonb DEFAULT '[]'::jsonb NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT kelompok_riset_data_singleton CHECK ((id = 1))
);


ALTER TABLE public.kelompok_riset_data OWNER TO postgres;

--
-- Name: logbook_dropdown_settings; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.logbook_dropdown_settings (
    id text NOT NULL,
    settings jsonb NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_by uuid,
    CONSTRAINT logbook_dropdown_settings_id_check CHECK ((id = 'global'::text))
);


ALTER TABLE public.logbook_dropdown_settings OWNER TO postgres;

--
-- Name: logbook_year_settings; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.logbook_year_settings (
    id boolean DEFAULT true NOT NULL,
    global_years integer[] DEFAULT '{}'::integer[] NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT logbook_year_settings_id_check CHECK (id)
);


ALTER TABLE public.logbook_year_settings OWNER TO postgres;

--
-- Name: monthly_report_outputs; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.monthly_report_outputs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    monthly_report_id uuid NOT NULL,
    urutan smallint DEFAULT 0 NOT NULL,
    jenis text DEFAULT ''::text NOT NULL,
    judul text DEFAULT ''::text NOT NULL,
    status text DEFAULT ''::text NOT NULL,
    capaian numeric DEFAULT 0 NOT NULL,
    keterangan text DEFAULT ''::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    owner_id uuid,
    CONSTRAINT monthly_report_outputs_capaian_check CHECK (((capaian >= (0)::numeric) AND (capaian <= (100)::numeric)))
);


ALTER TABLE public.monthly_report_outputs OWNER TO postgres;

--
-- Name: monthly_reports; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.monthly_reports (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    activity_id uuid NOT NULL,
    bulan smallint NOT NULL,
    uraian text DEFAULT ''::text NOT NULL,
    kendala text DEFAULT ''::text NOT NULL,
    mitigasi text DEFAULT ''::text NOT NULL,
    output_jenis text DEFAULT ''::text NOT NULL,
    output_judul text DEFAULT ''::text NOT NULL,
    output_status text DEFAULT 'Belum Mulai'::text NOT NULL,
    output_capaian numeric(5,2) DEFAULT 0 NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    owner_id uuid,
    tahun integer NOT NULL,
    CONSTRAINT monthly_reports_bulan_check CHECK (((bulan >= 1) AND (bulan <= 12))),
    CONSTRAINT monthly_reports_output_capaian_check CHECK (((output_capaian >= (0)::numeric) AND (output_capaian <= (100)::numeric)))
);


ALTER TABLE public.monthly_reports OWNER TO postgres;

--
-- Name: pending_email_changes; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.pending_email_changes (
    user_id uuid NOT NULL,
    new_email text NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.pending_email_changes OWNER TO postgres;

--
-- Name: profiles; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.profiles (
    id uuid NOT NULL,
    full_name text,
    role text DEFAULT 'researcher'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    unit_kerja text,
    satuan_kerja text,
    avatar_file_id text,
    nip text,
    visible_logbook_years integer[],
    CONSTRAINT profiles_role_check CHECK ((role = ANY (ARRAY['researcher'::text, 'admin'::text])))
);


ALTER TABLE public.profiles OWNER TO postgres;

--
-- Name: pusat_riset; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.pusat_riset (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    nama text NOT NULL,
    urutan integer DEFAULT 0 NOT NULL
);


ALTER TABLE public.pusat_riset OWNER TO postgres;

--
-- Name: rekappendanaan; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.rekappendanaan (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    skema text NOT NULL,
    jenis text DEFAULT ''::text NOT NULL,
    ketua text NOT NULL,
    judul text NOT NULL,
    pusat_riset text NOT NULL,
    jangka_bulan integer,
    dana jsonb DEFAULT '[null, null, null]'::jsonb NOT NULL,
    nomor_sk text DEFAULT ''::text NOT NULL,
    tanggal_sk text DEFAULT ''::text NOT NULL,
    status text DEFAULT ''::text NOT NULL,
    keterangan text DEFAULT ''::text NOT NULL,
    link text DEFAULT ''::text NOT NULL,
    link_label text DEFAULT ''::text NOT NULL,
    urutan integer DEFAULT 0 NOT NULL,
    created_by uuid DEFAULT auth.uid(),
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT rekappendanaan_dana_check CHECK ((jsonb_typeof(dana) = 'array'::text)),
    CONSTRAINT rekappendanaan_jangka_bulan_check CHECK (((jangka_bulan IS NULL) OR (jangka_bulan >= 1))),
    CONSTRAINT rekappendanaan_skema_check CHECK ((skema = ANY (ARRAY['PRIS'::text, 'RIIM'::text])))
);


ALTER TABLE public.rekappendanaan OWNER TO postgres;

--
-- Name: support_files; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.support_files (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    monthly_report_id uuid NOT NULL,
    kategori text NOT NULL,
    label text NOT NULL,
    url text,
    storage_path text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    bytes bigint,
    mime_type text,
    monthly_report_output_id uuid,
    owner_id uuid,
    CONSTRAINT support_files_check CHECK (((url IS NOT NULL) OR (storage_path IS NOT NULL))),
    CONSTRAINT support_files_kategori_check CHECK ((kategori = ANY (ARRAY['aktivitas'::text, 'output'::text])))
);


ALTER TABLE public.support_files OWNER TO postgres;

--
-- Name: target_outputs; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.target_outputs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    activity_id uuid NOT NULL,
    jenis text NOT NULL,
    jumlah integer DEFAULT 1 NOT NULL,
    CONSTRAINT target_outputs_jumlah_check CHECK ((jumlah >= 0))
);


ALTER TABLE public.target_outputs OWNER TO postgres;

--
-- Name: activities activities_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.activities
    ADD CONSTRAINT activities_pkey PRIMARY KEY (id);


--
-- Name: agendas agendas_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.agendas
    ADD CONSTRAINT agendas_pkey PRIMARY KEY (id);


--
-- Name: anggota_kelompok anggota_kelompok_kelompok_id_nip_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.anggota_kelompok
    ADD CONSTRAINT anggota_kelompok_kelompok_id_nip_key UNIQUE (kelompok_id, nip);


--
-- Name: anggota_kelompok anggota_kelompok_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.anggota_kelompok
    ADD CONSTRAINT anggota_kelompok_pkey PRIMARY KEY (id);


--
-- Name: kelompok_riset_data kelompok_riset_data_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.kelompok_riset_data
    ADD CONSTRAINT kelompok_riset_data_pkey PRIMARY KEY (id);


--
-- Name: kelompok_riset kelompok_riset_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.kelompok_riset
    ADD CONSTRAINT kelompok_riset_pkey PRIMARY KEY (id);


--
-- Name: kelompok_riset kelompok_riset_pusat_riset_id_nama_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.kelompok_riset
    ADD CONSTRAINT kelompok_riset_pusat_riset_id_nama_key UNIQUE (pusat_riset_id, nama);


--
-- Name: logbook_dropdown_settings logbook_dropdown_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.logbook_dropdown_settings
    ADD CONSTRAINT logbook_dropdown_settings_pkey PRIMARY KEY (id);


--
-- Name: logbook_year_settings logbook_year_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.logbook_year_settings
    ADD CONSTRAINT logbook_year_settings_pkey PRIMARY KEY (id);


--
-- Name: monthly_report_outputs monthly_report_outputs_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.monthly_report_outputs
    ADD CONSTRAINT monthly_report_outputs_pkey PRIMARY KEY (id);


--
-- Name: monthly_report_outputs monthly_report_outputs_report_order_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.monthly_report_outputs
    ADD CONSTRAINT monthly_report_outputs_report_order_key UNIQUE (monthly_report_id, urutan);


--
-- Name: monthly_reports monthly_reports_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.monthly_reports
    ADD CONSTRAINT monthly_reports_pkey PRIMARY KEY (id);


--
-- Name: pending_email_changes pending_email_changes_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.pending_email_changes
    ADD CONSTRAINT pending_email_changes_pkey PRIMARY KEY (user_id);


--
-- Name: profiles profiles_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_pkey PRIMARY KEY (id);


--
-- Name: pusat_riset pusat_riset_nama_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.pusat_riset
    ADD CONSTRAINT pusat_riset_nama_key UNIQUE (nama);


--
-- Name: pusat_riset pusat_riset_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.pusat_riset
    ADD CONSTRAINT pusat_riset_pkey PRIMARY KEY (id);


--
-- Name: rekappendanaan rekappendanaan_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.rekappendanaan
    ADD CONSTRAINT rekappendanaan_pkey PRIMARY KEY (id);


--
-- Name: support_files support_files_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.support_files
    ADD CONSTRAINT support_files_pkey PRIMARY KEY (id);


--
-- Name: target_outputs target_outputs_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.target_outputs
    ADD CONSTRAINT target_outputs_pkey PRIMARY KEY (id);


--
-- Name: activities_execution_period_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX activities_execution_period_idx ON public.activities USING btree (bulan_mulai_pelaksanaan, bulan_selesai_pelaksanaan);


--
-- Name: activities_owner_id_tahun_pelaksanaan_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX activities_owner_id_tahun_pelaksanaan_idx ON public.activities USING btree (owner_id, tahun_pelaksanaan);


--
-- Name: agendas_tanggal_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX agendas_tanggal_idx ON public.agendas USING btree (tanggal);


--
-- Name: idx_monthly_report_outputs_mr_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_monthly_report_outputs_mr_id ON public.monthly_report_outputs USING btree (monthly_report_id);


--
-- Name: idx_monthly_report_outputs_owner_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_monthly_report_outputs_owner_id ON public.monthly_report_outputs USING btree (owner_id);


--
-- Name: idx_monthly_reports_activity_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_monthly_reports_activity_id ON public.monthly_reports USING btree (activity_id);


--
-- Name: idx_monthly_reports_owner_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_monthly_reports_owner_id ON public.monthly_reports USING btree (owner_id);


--
-- Name: idx_support_files_mr_output_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_support_files_mr_output_id ON public.support_files USING btree (monthly_report_output_id);


--
-- Name: idx_support_files_owner_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_support_files_owner_id ON public.support_files USING btree (owner_id);


--
-- Name: monthly_report_outputs_report_id_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX monthly_report_outputs_report_id_idx ON public.monthly_report_outputs USING btree (monthly_report_id);


--
-- Name: monthly_reports_activity_year_month_unique; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX monthly_reports_activity_year_month_unique ON public.monthly_reports USING btree (activity_id, tahun, bulan);


--
-- Name: profiles_nip_unique; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX profiles_nip_unique ON public.profiles USING btree (nip) WHERE (nip IS NOT NULL);


--
-- Name: profiles_nip_unique_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX profiles_nip_unique_idx ON public.profiles USING btree (regexp_replace(btrim(nip), '\s+'::text, ''::text, 'g'::text)) WHERE ((nip IS NOT NULL) AND (btrim(nip) <> ''::text));


--
-- Name: support_files_monthly_report_id_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX support_files_monthly_report_id_idx ON public.support_files USING btree (monthly_report_id);


--
-- Name: support_files_monthly_report_output_id_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX support_files_monthly_report_output_id_idx ON public.support_files USING btree (monthly_report_output_id);


--
-- Name: target_outputs_activity_id_idx; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX target_outputs_activity_id_idx ON public.target_outputs USING btree (activity_id);


--
-- Name: activities activities_execution_period_defaults; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER activities_execution_period_defaults BEFORE INSERT OR UPDATE ON public.activities FOR EACH ROW EXECUTE FUNCTION public.set_activity_execution_period_defaults();


--
-- Name: monthly_reports monthly_reports_set_year_from_activity; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER monthly_reports_set_year_from_activity BEFORE INSERT OR UPDATE OF activity_id, tahun ON public.monthly_reports FOR EACH ROW EXECUTE FUNCTION public.set_monthly_report_year_from_activity();


--
-- Name: activities trg_activities_updated; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_activities_updated BEFORE UPDATE ON public.activities FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();


--
-- Name: activities trg_activity_create_months; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_activity_create_months AFTER INSERT ON public.activities FOR EACH ROW EXECUTE FUNCTION public.create_monthly_rows();


--
-- Name: monthly_reports trg_monthly_updated; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_monthly_updated BEFORE UPDATE ON public.monthly_reports FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();


--
-- Name: profiles trg_prevent_role_change; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_prevent_role_change BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.prevent_role_change();


--
-- Name: monthly_reports trg_set_monthly_report_owner; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_set_monthly_report_owner BEFORE INSERT ON public.monthly_reports FOR EACH ROW EXECUTE FUNCTION public.set_monthly_report_owner();


--
-- Name: monthly_report_outputs trg_set_mro_owner; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_set_mro_owner BEFORE INSERT ON public.monthly_report_outputs FOR EACH ROW EXECUTE FUNCTION public.set_mro_owner();


--
-- Name: support_files trg_set_support_file_owner; Type: TRIGGER; Schema: public; Owner: postgres
--

CREATE TRIGGER trg_set_support_file_owner BEFORE INSERT ON public.support_files FOR EACH ROW EXECUTE FUNCTION public.set_support_file_owner();


--
-- Name: activities activities_owner_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.activities
    ADD CONSTRAINT activities_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES public.profiles(id) ON DELETE CASCADE;


--
-- Name: agendas agendas_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.agendas
    ADD CONSTRAINT agendas_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.profiles(id) ON DELETE SET NULL;


--
-- Name: anggota_kelompok anggota_kelompok_kelompok_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.anggota_kelompok
    ADD CONSTRAINT anggota_kelompok_kelompok_id_fkey FOREIGN KEY (kelompok_id) REFERENCES public.kelompok_riset(id) ON DELETE CASCADE;


--
-- Name: kelompok_riset kelompok_riset_pusat_riset_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.kelompok_riset
    ADD CONSTRAINT kelompok_riset_pusat_riset_id_fkey FOREIGN KEY (pusat_riset_id) REFERENCES public.pusat_riset(id) ON DELETE CASCADE;


--
-- Name: logbook_dropdown_settings logbook_dropdown_settings_updated_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.logbook_dropdown_settings
    ADD CONSTRAINT logbook_dropdown_settings_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES auth.users(id);


--
-- Name: monthly_report_outputs monthly_report_outputs_monthly_report_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.monthly_report_outputs
    ADD CONSTRAINT monthly_report_outputs_monthly_report_id_fkey FOREIGN KEY (monthly_report_id) REFERENCES public.monthly_reports(id) ON DELETE CASCADE;


--
-- Name: monthly_report_outputs monthly_report_outputs_owner_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.monthly_report_outputs
    ADD CONSTRAINT monthly_report_outputs_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES public.profiles(id);


--
-- Name: monthly_reports monthly_reports_activity_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.monthly_reports
    ADD CONSTRAINT monthly_reports_activity_id_fkey FOREIGN KEY (activity_id) REFERENCES public.activities(id) ON DELETE CASCADE;


--
-- Name: monthly_reports monthly_reports_owner_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.monthly_reports
    ADD CONSTRAINT monthly_reports_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES public.profiles(id);


--
-- Name: pending_email_changes pending_email_changes_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.pending_email_changes
    ADD CONSTRAINT pending_email_changes_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: profiles profiles_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: rekappendanaan rekappendanaan_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.rekappendanaan
    ADD CONSTRAINT rekappendanaan_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.profiles(id);


--
-- Name: support_files support_files_monthly_report_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.support_files
    ADD CONSTRAINT support_files_monthly_report_id_fkey FOREIGN KEY (monthly_report_id) REFERENCES public.monthly_reports(id) ON DELETE CASCADE;


--
-- Name: support_files support_files_monthly_report_output_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.support_files
    ADD CONSTRAINT support_files_monthly_report_output_id_fkey FOREIGN KEY (monthly_report_output_id) REFERENCES public.monthly_report_outputs(id) ON DELETE CASCADE;


--
-- Name: support_files support_files_owner_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.support_files
    ADD CONSTRAINT support_files_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES public.profiles(id);


--
-- Name: target_outputs target_outputs_activity_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.target_outputs
    ADD CONSTRAINT target_outputs_activity_id_fkey FOREIGN KEY (activity_id) REFERENCES public.activities(id) ON DELETE CASCADE;


--
-- Name: agendas Admins can delete agendas; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Admins can delete agendas" ON public.agendas FOR DELETE TO authenticated USING (public.is_admin());


--
-- Name: target_outputs Admins can delete all target_outputs; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Admins can delete all target_outputs" ON public.target_outputs FOR DELETE USING (public.is_admin());


--
-- Name: agendas Admins can insert agendas; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Admins can insert agendas" ON public.agendas FOR INSERT TO authenticated WITH CHECK (public.is_admin());


--
-- Name: target_outputs Admins can insert all target_outputs; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Admins can insert all target_outputs" ON public.target_outputs FOR INSERT WITH CHECK (public.is_admin());


--
-- Name: logbook_dropdown_settings Admins can insert global logbook dropdown settings; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Admins can insert global logbook dropdown settings" ON public.logbook_dropdown_settings FOR INSERT TO authenticated WITH CHECK (((id = 'global'::text) AND public.is_admin()));


--
-- Name: anggota_kelompok Admins can manage anggota_kelompok; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Admins can manage anggota_kelompok" ON public.anggota_kelompok TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());


--
-- Name: kelompok_riset Admins can manage kelompok_riset; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Admins can manage kelompok_riset" ON public.kelompok_riset TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());


--
-- Name: pusat_riset Admins can manage pusat_riset; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Admins can manage pusat_riset" ON public.pusat_riset TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());


--
-- Name: rekappendanaan Admins can manage rekap pendanaan; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Admins can manage rekap pendanaan" ON public.rekappendanaan TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.role = 'admin'::text))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.role = 'admin'::text)))));


--
-- Name: profiles Admins can select all profiles; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Admins can select all profiles" ON public.profiles FOR SELECT USING (public.is_admin());


--
-- Name: target_outputs Admins can select all target_outputs; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Admins can select all target_outputs" ON public.target_outputs FOR SELECT USING (public.is_admin());


--
-- Name: agendas Admins can update agendas; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Admins can update agendas" ON public.agendas FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());


--
-- Name: logbook_dropdown_settings Admins can update global logbook dropdown settings; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Admins can update global logbook dropdown settings" ON public.logbook_dropdown_settings FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (((id = 'global'::text) AND public.is_admin()));


--
-- Name: anggota_kelompok Authenticated can view anggota_kelompok; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Authenticated can view anggota_kelompok" ON public.anggota_kelompok FOR SELECT TO authenticated USING (true);


--
-- Name: kelompok_riset Authenticated can view kelompok_riset; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Authenticated can view kelompok_riset" ON public.kelompok_riset FOR SELECT TO authenticated USING (true);


--
-- Name: pusat_riset Authenticated can view pusat_riset; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Authenticated can view pusat_riset" ON public.pusat_riset FOR SELECT TO authenticated USING (true);


--
-- Name: logbook_dropdown_settings Authenticated users can read global logbook dropdown settings; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Authenticated users can read global logbook dropdown settings" ON public.logbook_dropdown_settings FOR SELECT TO authenticated USING (true);


--
-- Name: logbook_year_settings Authenticated users can read logbook year settings; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Authenticated users can read logbook year settings" ON public.logbook_year_settings FOR SELECT TO authenticated USING (true);


--
-- Name: agendas Authenticated users can view agendas; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Authenticated users can view agendas" ON public.agendas FOR SELECT TO authenticated USING (true);


--
-- Name: kelompok_riset_data Kelompok riset bisa dibaca semua orang; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Kelompok riset bisa dibaca semua orang" ON public.kelompok_riset_data FOR SELECT USING (true);


--
-- Name: kelompok_riset_data Kelompok riset hanya bisa diubah pengguna login; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Kelompok riset hanya bisa diubah pengguna login" ON public.kelompok_riset_data USING ((auth.role() = 'authenticated'::text)) WITH CHECK ((auth.role() = 'authenticated'::text));


--
-- Name: target_outputs Users can delete own target_outputs; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Users can delete own target_outputs" ON public.target_outputs FOR DELETE USING ((EXISTS ( SELECT 1
   FROM public.activities
  WHERE ((activities.id = target_outputs.activity_id) AND (activities.owner_id = auth.uid())))));


--
-- Name: target_outputs Users can insert own target_outputs; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "Users can insert own target_outputs" ON public.target_outputs FOR INSERT WITH CHECK ((EXISTS ( SELECT 1
   FROM public.activities
  WHERE ((activities.id = target_outputs.activity_id) AND (activities.owner_id = auth.uid())))));


--
-- Name: activities; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.activities ENABLE ROW LEVEL SECURITY;

--
-- Name: activities activities_delete; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY activities_delete ON public.activities FOR DELETE USING (((owner_id = ( SELECT auth.uid() AS uid)) OR public.is_admin()));


--
-- Name: activities activities_select; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY activities_select ON public.activities FOR SELECT USING (((owner_id = ( SELECT auth.uid() AS uid)) OR public.is_admin()));


--
-- Name: activities activities_update; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY activities_update ON public.activities FOR UPDATE USING (((owner_id = ( SELECT auth.uid() AS uid)) OR public.is_admin())) WITH CHECK (((owner_id = ( SELECT auth.uid() AS uid)) OR public.is_admin()));


--
-- Name: agendas; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.agendas ENABLE ROW LEVEL SECURITY;

--
-- Name: activities aktivitas: buat milik sendiri; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "aktivitas: buat milik sendiri" ON public.activities FOR INSERT WITH CHECK ((owner_id = ( SELECT auth.uid() AS uid)));


--
-- Name: activities aktivitas: ubah milik sendiri; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "aktivitas: ubah milik sendiri" ON public.activities FOR UPDATE USING ((owner_id = ( SELECT auth.uid() AS uid))) WITH CHECK ((owner_id = ( SELECT auth.uid() AS uid)));


--
-- Name: anggota_kelompok; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.anggota_kelompok ENABLE ROW LEVEL SECURITY;

--
-- Name: monthly_reports bulanan: ubah milik sendiri; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "bulanan: ubah milik sendiri" ON public.monthly_reports FOR UPDATE USING (public.owns_activity(activity_id)) WITH CHECK (public.owns_activity(activity_id));


--
-- Name: kelompok_riset; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.kelompok_riset ENABLE ROW LEVEL SECURITY;

--
-- Name: kelompok_riset_data; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.kelompok_riset_data ENABLE ROW LEVEL SECURITY;

--
-- Name: logbook_dropdown_settings; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.logbook_dropdown_settings ENABLE ROW LEVEL SECURITY;

--
-- Name: logbook_year_settings; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.logbook_year_settings ENABLE ROW LEVEL SECURITY;

--
-- Name: monthly_report_outputs; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.monthly_report_outputs ENABLE ROW LEVEL SECURITY;

--
-- Name: monthly_report_outputs monthly_report_outputs_delete; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY monthly_report_outputs_delete ON public.monthly_report_outputs FOR DELETE USING (((owner_id = ( SELECT auth.uid() AS uid)) OR public.is_admin()));


--
-- Name: monthly_report_outputs monthly_report_outputs_insert; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY monthly_report_outputs_insert ON public.monthly_report_outputs FOR INSERT WITH CHECK (((owner_id = ( SELECT auth.uid() AS uid)) OR public.is_admin()));


--
-- Name: monthly_report_outputs monthly_report_outputs_select; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY monthly_report_outputs_select ON public.monthly_report_outputs FOR SELECT USING (((owner_id = ( SELECT auth.uid() AS uid)) OR public.is_admin()));


--
-- Name: monthly_report_outputs monthly_report_outputs_update; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY monthly_report_outputs_update ON public.monthly_report_outputs FOR UPDATE USING (((owner_id = ( SELECT auth.uid() AS uid)) OR public.is_admin())) WITH CHECK (((owner_id = ( SELECT auth.uid() AS uid)) OR public.is_admin()));


--
-- Name: monthly_reports; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.monthly_reports ENABLE ROW LEVEL SECURITY;

--
-- Name: monthly_reports monthly_reports_delete; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY monthly_reports_delete ON public.monthly_reports FOR DELETE USING ((public.owns_activity(activity_id) OR public.is_admin()));


--
-- Name: monthly_reports monthly_reports_select; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY monthly_reports_select ON public.monthly_reports FOR SELECT USING (((owner_id = ( SELECT auth.uid() AS uid)) OR public.is_admin()));


--
-- Name: monthly_reports monthly_reports_update; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY monthly_reports_update ON public.monthly_reports FOR UPDATE USING ((public.owns_activity(activity_id) OR public.is_admin())) WITH CHECK ((public.owns_activity(activity_id) OR public.is_admin()));


--
-- Name: pending_email_changes; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.pending_email_changes ENABLE ROW LEVEL SECURITY;

--
-- Name: profiles profil: lihat sendiri atau admin; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "profil: lihat sendiri atau admin" ON public.profiles FOR SELECT USING (((id = ( SELECT auth.uid() AS uid)) OR public.is_admin()));


--
-- Name: profiles profil: update sendiri; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "profil: update sendiri" ON public.profiles FOR UPDATE USING ((id = ( SELECT auth.uid() AS uid))) WITH CHECK ((id = ( SELECT auth.uid() AS uid)));


--
-- Name: profiles; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

--
-- Name: pusat_riset; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.pusat_riset ENABLE ROW LEVEL SECURITY;

--
-- Name: rekappendanaan; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.rekappendanaan ENABLE ROW LEVEL SECURITY;

--
-- Name: support_files; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.support_files ENABLE ROW LEVEL SECURITY;

--
-- Name: support_files support_files_delete; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY support_files_delete ON public.support_files FOR DELETE USING (((owner_id = ( SELECT auth.uid() AS uid)) OR public.is_admin()));


--
-- Name: support_files support_files_insert; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY support_files_insert ON public.support_files FOR INSERT WITH CHECK (((owner_id = ( SELECT auth.uid() AS uid)) OR public.is_admin()));


--
-- Name: support_files support_files_insert_own_or_admin; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY support_files_insert_own_or_admin ON public.support_files FOR INSERT TO authenticated WITH CHECK ((public.owns_report(monthly_report_id) OR public.is_admin()));


--
-- Name: support_files support_files_select; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY support_files_select ON public.support_files FOR SELECT USING (((owner_id = ( SELECT auth.uid() AS uid)) OR public.is_admin()));


--
-- Name: support_files support_files_select_own_or_admin; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY support_files_select_own_or_admin ON public.support_files FOR SELECT TO authenticated USING (((EXISTS ( SELECT 1
   FROM (public.monthly_reports mr
     JOIN public.activities activity ON ((activity.id = mr.activity_id)))
  WHERE ((mr.id = support_files.monthly_report_id) AND (activity.owner_id = auth.uid())))) OR (EXISTS ( SELECT 1
   FROM public.profiles profile
  WHERE ((profile.id = auth.uid()) AND (profile.role = 'admin'::text))))));


--
-- Name: support_files support_files_update; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY support_files_update ON public.support_files FOR UPDATE USING (((owner_id = ( SELECT auth.uid() AS uid)) OR public.is_admin())) WITH CHECK (((owner_id = ( SELECT auth.uid() AS uid)) OR public.is_admin()));


--
-- Name: target_outputs target: kelola milik sendiri; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "target: kelola milik sendiri" ON public.target_outputs USING (public.owns_activity(activity_id)) WITH CHECK (public.owns_activity(activity_id));


--
-- Name: target_outputs target: lihat; Type: POLICY; Schema: public; Owner: postgres
--

CREATE POLICY "target: lihat" ON public.target_outputs FOR SELECT USING ((public.owns_activity(activity_id) OR public.is_admin()));


--
-- Name: target_outputs; Type: ROW SECURITY; Schema: public; Owner: postgres
--

ALTER TABLE public.target_outputs ENABLE ROW LEVEL SECURITY;

--
-- Name: SCHEMA public; Type: ACL; Schema: -; Owner: pg_database_owner
--

GRANT USAGE ON SCHEMA public TO postgres;
GRANT USAGE ON SCHEMA public TO anon;
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT USAGE ON SCHEMA public TO service_role;


--
-- Name: FUNCTION admin_bulk_update_activity_funding(p_activity_ids uuid[], p_kategori_pendanaan text, p_unit_pengampu_difa text, p_program_skema_pendanaan text); Type: ACL; Schema: public; Owner: postgres
--

REVOKE ALL ON FUNCTION public.admin_bulk_update_activity_funding(p_activity_ids uuid[], p_kategori_pendanaan text, p_unit_pengampu_difa text, p_program_skema_pendanaan text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.admin_bulk_update_activity_funding(p_activity_ids uuid[], p_kategori_pendanaan text, p_unit_pengampu_difa text, p_program_skema_pendanaan text) TO service_role;


--
-- Name: FUNCTION create_monthly_rows(); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.create_monthly_rows() TO anon;
GRANT ALL ON FUNCTION public.create_monthly_rows() TO authenticated;
GRANT ALL ON FUNCTION public.create_monthly_rows() TO service_role;


--
-- Name: FUNCTION get_available_logbook_years(); Type: ACL; Schema: public; Owner: postgres
--

REVOKE ALL ON FUNCTION public.get_available_logbook_years() FROM PUBLIC;
GRANT ALL ON FUNCTION public.get_available_logbook_years() TO anon;
GRANT ALL ON FUNCTION public.get_available_logbook_years() TO authenticated;
GRANT ALL ON FUNCTION public.get_available_logbook_years() TO service_role;


--
-- Name: FUNCTION get_completion_leaderboard(); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.get_completion_leaderboard() TO anon;
GRANT ALL ON FUNCTION public.get_completion_leaderboard() TO authenticated;
GRANT ALL ON FUNCTION public.get_completion_leaderboard() TO service_role;


--
-- Name: FUNCTION get_completion_leaderboard(p_year integer); Type: ACL; Schema: public; Owner: postgres
--

REVOKE ALL ON FUNCTION public.get_completion_leaderboard(p_year integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.get_completion_leaderboard(p_year integer) TO anon;
GRANT ALL ON FUNCTION public.get_completion_leaderboard(p_year integer) TO authenticated;
GRANT ALL ON FUNCTION public.get_completion_leaderboard(p_year integer) TO service_role;


--
-- Name: FUNCTION get_database_size_bytes(); Type: ACL; Schema: public; Owner: postgres
--

REVOKE ALL ON FUNCTION public.get_database_size_bytes() FROM PUBLIC;
GRANT ALL ON FUNCTION public.get_database_size_bytes() TO service_role;


--
-- Name: FUNCTION get_triwulan_dashboard(); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.get_triwulan_dashboard() TO anon;
GRANT ALL ON FUNCTION public.get_triwulan_dashboard() TO authenticated;
GRANT ALL ON FUNCTION public.get_triwulan_dashboard() TO service_role;


--
-- Name: FUNCTION get_triwulan_dashboard(p_year integer); Type: ACL; Schema: public; Owner: postgres
--

REVOKE ALL ON FUNCTION public.get_triwulan_dashboard(p_year integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.get_triwulan_dashboard(p_year integer) TO anon;
GRANT ALL ON FUNCTION public.get_triwulan_dashboard(p_year integer) TO authenticated;
GRANT ALL ON FUNCTION public.get_triwulan_dashboard(p_year integer) TO service_role;


--
-- Name: FUNCTION handle_new_user(); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.handle_new_user() TO anon;
GRANT ALL ON FUNCTION public.handle_new_user() TO authenticated;
GRANT ALL ON FUNCTION public.handle_new_user() TO service_role;


--
-- Name: FUNCTION is_admin(); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.is_admin() TO anon;
GRANT ALL ON FUNCTION public.is_admin() TO authenticated;
GRANT ALL ON FUNCTION public.is_admin() TO service_role;


--
-- Name: FUNCTION owns_activity(act_id uuid); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.owns_activity(act_id uuid) TO anon;
GRANT ALL ON FUNCTION public.owns_activity(act_id uuid) TO authenticated;
GRANT ALL ON FUNCTION public.owns_activity(act_id uuid) TO service_role;


--
-- Name: FUNCTION owns_report(rep_id uuid); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.owns_report(rep_id uuid) TO anon;
GRANT ALL ON FUNCTION public.owns_report(rep_id uuid) TO authenticated;
GRANT ALL ON FUNCTION public.owns_report(rep_id uuid) TO service_role;


--
-- Name: FUNCTION ping(); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.ping() TO anon;
GRANT ALL ON FUNCTION public.ping() TO authenticated;
GRANT ALL ON FUNCTION public.ping() TO service_role;


--
-- Name: FUNCTION prevent_role_change(); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.prevent_role_change() TO anon;
GRANT ALL ON FUNCTION public.prevent_role_change() TO authenticated;
GRANT ALL ON FUNCTION public.prevent_role_change() TO service_role;


--
-- Name: FUNCTION set_activity_execution_period_defaults(); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.set_activity_execution_period_defaults() TO anon;
GRANT ALL ON FUNCTION public.set_activity_execution_period_defaults() TO authenticated;
GRANT ALL ON FUNCTION public.set_activity_execution_period_defaults() TO service_role;


--
-- Name: FUNCTION set_global_logbook_years(p_years integer[]); Type: ACL; Schema: public; Owner: postgres
--

REVOKE ALL ON FUNCTION public.set_global_logbook_years(p_years integer[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.set_global_logbook_years(p_years integer[]) TO anon;
GRANT ALL ON FUNCTION public.set_global_logbook_years(p_years integer[]) TO authenticated;
GRANT ALL ON FUNCTION public.set_global_logbook_years(p_years integer[]) TO service_role;


--
-- Name: FUNCTION set_monthly_report_owner(); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.set_monthly_report_owner() TO anon;
GRANT ALL ON FUNCTION public.set_monthly_report_owner() TO authenticated;
GRANT ALL ON FUNCTION public.set_monthly_report_owner() TO service_role;


--
-- Name: FUNCTION set_monthly_report_year_from_activity(); Type: ACL; Schema: public; Owner: postgres
--

REVOKE ALL ON FUNCTION public.set_monthly_report_year_from_activity() FROM PUBLIC;
GRANT ALL ON FUNCTION public.set_monthly_report_year_from_activity() TO service_role;


--
-- Name: FUNCTION set_mro_owner(); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.set_mro_owner() TO anon;
GRANT ALL ON FUNCTION public.set_mro_owner() TO authenticated;
GRANT ALL ON FUNCTION public.set_mro_owner() TO service_role;


--
-- Name: FUNCTION set_researcher_logbook_years(p_researcher_id uuid, p_years integer[]); Type: ACL; Schema: public; Owner: postgres
--

REVOKE ALL ON FUNCTION public.set_researcher_logbook_years(p_researcher_id uuid, p_years integer[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.set_researcher_logbook_years(p_researcher_id uuid, p_years integer[]) TO anon;
GRANT ALL ON FUNCTION public.set_researcher_logbook_years(p_researcher_id uuid, p_years integer[]) TO authenticated;
GRANT ALL ON FUNCTION public.set_researcher_logbook_years(p_researcher_id uuid, p_years integer[]) TO service_role;


--
-- Name: FUNCTION set_support_file_owner(); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.set_support_file_owner() TO anon;
GRANT ALL ON FUNCTION public.set_support_file_owner() TO authenticated;
GRANT ALL ON FUNCTION public.set_support_file_owner() TO service_role;


--
-- Name: FUNCTION set_updated_at(); Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON FUNCTION public.set_updated_at() TO anon;
GRANT ALL ON FUNCTION public.set_updated_at() TO authenticated;
GRANT ALL ON FUNCTION public.set_updated_at() TO service_role;


--
-- Name: FUNCTION sync_rekappendanaan(p_rows jsonb); Type: ACL; Schema: public; Owner: postgres
--

REVOKE ALL ON FUNCTION public.sync_rekappendanaan(p_rows jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.sync_rekappendanaan(p_rows jsonb) TO anon;
GRANT ALL ON FUNCTION public.sync_rekappendanaan(p_rows jsonb) TO authenticated;
GRANT ALL ON FUNCTION public.sync_rekappendanaan(p_rows jsonb) TO service_role;


--
-- Name: TABLE activities; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.activities TO anon;
GRANT ALL ON TABLE public.activities TO authenticated;
GRANT ALL ON TABLE public.activities TO service_role;


--
-- Name: TABLE agendas; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.agendas TO anon;
GRANT ALL ON TABLE public.agendas TO authenticated;
GRANT ALL ON TABLE public.agendas TO service_role;


--
-- Name: TABLE anggota_kelompok; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.anggota_kelompok TO anon;
GRANT ALL ON TABLE public.anggota_kelompok TO authenticated;
GRANT ALL ON TABLE public.anggota_kelompok TO service_role;


--
-- Name: TABLE kelompok_riset; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.kelompok_riset TO anon;
GRANT ALL ON TABLE public.kelompok_riset TO authenticated;
GRANT ALL ON TABLE public.kelompok_riset TO service_role;


--
-- Name: TABLE kelompok_riset_data; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.kelompok_riset_data TO anon;
GRANT ALL ON TABLE public.kelompok_riset_data TO authenticated;
GRANT ALL ON TABLE public.kelompok_riset_data TO service_role;


--
-- Name: TABLE logbook_dropdown_settings; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.logbook_dropdown_settings TO anon;
GRANT ALL ON TABLE public.logbook_dropdown_settings TO authenticated;
GRANT ALL ON TABLE public.logbook_dropdown_settings TO service_role;


--
-- Name: TABLE logbook_year_settings; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.logbook_year_settings TO anon;
GRANT ALL ON TABLE public.logbook_year_settings TO authenticated;
GRANT ALL ON TABLE public.logbook_year_settings TO service_role;


--
-- Name: TABLE monthly_report_outputs; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.monthly_report_outputs TO anon;
GRANT ALL ON TABLE public.monthly_report_outputs TO authenticated;
GRANT ALL ON TABLE public.monthly_report_outputs TO service_role;


--
-- Name: TABLE monthly_reports; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.monthly_reports TO anon;
GRANT ALL ON TABLE public.monthly_reports TO authenticated;
GRANT ALL ON TABLE public.monthly_reports TO service_role;


--
-- Name: TABLE pending_email_changes; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.pending_email_changes TO service_role;


--
-- Name: TABLE profiles; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.profiles TO anon;
GRANT ALL ON TABLE public.profiles TO authenticated;
GRANT ALL ON TABLE public.profiles TO service_role;


--
-- Name: TABLE pusat_riset; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.pusat_riset TO anon;
GRANT ALL ON TABLE public.pusat_riset TO authenticated;
GRANT ALL ON TABLE public.pusat_riset TO service_role;


--
-- Name: TABLE rekappendanaan; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.rekappendanaan TO anon;
GRANT ALL ON TABLE public.rekappendanaan TO authenticated;
GRANT ALL ON TABLE public.rekappendanaan TO service_role;


--
-- Name: TABLE support_files; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.support_files TO anon;
GRANT ALL ON TABLE public.support_files TO authenticated;
GRANT ALL ON TABLE public.support_files TO service_role;


--
-- Name: TABLE target_outputs; Type: ACL; Schema: public; Owner: postgres
--

GRANT ALL ON TABLE public.target_outputs TO anon;
GRANT ALL ON TABLE public.target_outputs TO authenticated;
GRANT ALL ON TABLE public.target_outputs TO service_role;


--
-- Name: DEFAULT PRIVILEGES FOR SEQUENCES; Type: DEFAULT ACL; Schema: public; Owner: postgres
--

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON SEQUENCES TO postgres;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON SEQUENCES TO anon;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON SEQUENCES TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON SEQUENCES TO service_role;


--
-- Name: DEFAULT PRIVILEGES FOR SEQUENCES; Type: DEFAULT ACL; Schema: public; Owner: supabase_admin
--

ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON SEQUENCES TO postgres;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON SEQUENCES TO anon;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON SEQUENCES TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON SEQUENCES TO service_role;


--
-- Name: DEFAULT PRIVILEGES FOR FUNCTIONS; Type: DEFAULT ACL; Schema: public; Owner: postgres
--

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON FUNCTIONS TO postgres;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON FUNCTIONS TO anon;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON FUNCTIONS TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON FUNCTIONS TO service_role;


--
-- Name: DEFAULT PRIVILEGES FOR FUNCTIONS; Type: DEFAULT ACL; Schema: public; Owner: supabase_admin
--

ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON FUNCTIONS TO postgres;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON FUNCTIONS TO anon;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON FUNCTIONS TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON FUNCTIONS TO service_role;


--
-- Name: DEFAULT PRIVILEGES FOR TABLES; Type: DEFAULT ACL; Schema: public; Owner: postgres
--

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO postgres;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO anon;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO service_role;


--
-- Name: DEFAULT PRIVILEGES FOR TABLES; Type: DEFAULT ACL; Schema: public; Owner: supabase_admin
--

ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON TABLES TO postgres;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON TABLES TO anon;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON TABLES TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON TABLES TO service_role;


--
-- PostgreSQL database dump complete
--

\unrestrict xQ1bOMVUGRySjtjaNNRObpWKQue15QuOGhKOGn2hfH9HkOvHFqcNjSb4AUDbdhE

