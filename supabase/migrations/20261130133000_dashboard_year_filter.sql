create or replace function public.get_triwulan_dashboard(p_year integer)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  pr_list text[] := array['PRA','PRTR','PRTS','PRTP'];
  pr_names text[] := array[
    'Pusat Riset Antariksa',
    'Pusat Riset Teknologi Roket',
    'Pusat Riset Teknologi Satelit',
    'Pusat Riset Teknologi Penerbangan'
  ];
  cat_keys text[] := array['publikasi','purwarupa','ki','model','paten','hakCipta'];
  cat_jenis text[] := array[
    'Publikasi',
    'Purwarupa',
    'KI (Kekayaan Intelektual)',
    'Model',
    'Paten',
    'Hak Cipta'
  ];
  quarters text[] := array['I','II','III','IV'];
  quarter_end_month integer[] := array[3,6,9,12];
  result jsonb;
  kategori_json jsonb;
  triwulan_json jsonb := '{}'::jsonb;
  q_idx integer;
  q text;
  end_month integer;
  pr_json jsonb;
  pr_idx integer;
  pr_code text;
  pr_name text;
  nilai_json jsonb;
  tvr_json jsonb;
  cat_idx integer;
  cat_key text;
  cat_jenis_val text;
  target_val numeric;
  realisasi_val numeric;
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
begin
  if p_year is null or p_year < 2000 or p_year > 2100 then
    raise exception 'Tahun dashboard tidak valid.';
  end if;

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
    org_purwarupa := 0;
    org_publikasi := 0;
    org_ki := 0;

    for pr_idx in 1..4 loop
      pr_code := pr_list[pr_idx];
      pr_name := pr_names[pr_idx];
      nilai_json := '{}'::jsonb;
      tvr_json := '{}'::jsonb;

      for cat_idx in 1..6 loop
        cat_key := cat_keys[cat_idx];
        cat_jenis_val := cat_jenis[cat_idx];

        select coalesce(sum(t.jumlah), 0)
        into target_val
        from target_outputs t
        join activities a on a.id = t.activity_id
        join profiles p on p.id = a.owner_id
        where a.tahun_pelaksanaan = p_year
          and p.unit_kerja = pr_name
          and t.jenis = cat_jenis_val;

        select count(*)
        into realisasi_val
        from (
          select distinct on (a.id) a.id, mr.output_status
          from activities a
          join profiles p on p.id = a.owner_id
          join monthly_reports mr on mr.activity_id = a.id
          where a.tahun_pelaksanaan = p_year
            and p.unit_kerja = pr_name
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
          tvr_json := tvr_json || jsonb_build_object(
            cat_key,
            jsonb_build_object('target', target_val, 'realisasi', realisasi_val)
          );
        end if;
      end loop;

      pr_json := pr_json || jsonb_build_array(jsonb_build_object(
        'nama', pr_code,
        'nilai', nilai_json,
        'targetVsRealisasi', tvr_json
      ));

      org_purwarupa := org_purwarupa + coalesce((nilai_json->>'purwarupa')::numeric, 0);
      org_publikasi := org_publikasi + coalesce((nilai_json->>'publikasi')::numeric, 0);
      org_ki := org_ki + coalesce((nilai_json->>'ki')::numeric, 0);
    end loop;

    select coalesce(sum(t.jumlah), 0)
    into org_target_pub
    from target_outputs t
    join activities a on a.id = t.activity_id
    where a.tahun_pelaksanaan = p_year and t.jenis = 'Publikasi';

    select coalesce(sum(t.jumlah), 0)
    into org_target_prw
    from target_outputs t
    join activities a on a.id = t.activity_id
    where a.tahun_pelaksanaan = p_year and t.jenis = 'Purwarupa';

    select coalesce(sum(t.jumlah), 0)
    into org_target_ki
    from target_outputs t
    join activities a on a.id = t.activity_id
    where a.tahun_pelaksanaan = p_year
      and t.jenis = 'KI (Kekayaan Intelektual)';

    select count(distinct a.owner_id)
    into ketua_target
    from activities a
    join profiles p on p.id = a.owner_id
    where a.tahun_pelaksanaan = p_year and p.role = 'researcher';

    select count(distinct a.owner_id)
    into ketua_real
    from activities a
    join monthly_reports mr on mr.activity_id = a.id
    where a.tahun_pelaksanaan = p_year
      and mr.bulan <= end_month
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
      'orpa', jsonb_build_object('chartMax', 30, 'komposisi', komposisi_json)
    ));
  end loop;

  result := jsonb_build_object('kategori', kategori_json, 'triwulan', triwulan_json);
  return result;
end;
$$;

create or replace function public.get_completion_leaderboard(p_year integer)
returns table (nama text, pr text, persen integer)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if p_year is null or p_year < 2000 or p_year > 2100 then
    raise exception 'Tahun leaderboard tidak valid.';
  end if;

  return query
  with due_rows as (
    select mr.*, a.owner_id
    from monthly_reports mr
    join activities a on a.id = mr.activity_id
    where a.tahun_pelaksanaan = p_year
      and (
        p_year < extract(year from now())::integer
        or mr.bulan <= extract(month from now())::integer
      )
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
    p.full_name::text as nama,
    coalesce(ukc.kode, p.unit_kerja, '-')::text as pr,
    coalesce(round(avg(s.row_score))::integer, 0) as persen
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
end;
$$;

revoke all on function public.get_triwulan_dashboard(integer) from public;
revoke all on function public.get_completion_leaderboard(integer) from public;
grant execute on function public.get_triwulan_dashboard(integer) to anon, authenticated;
grant execute on function public.get_completion_leaderboard(integer) to anon, authenticated;
