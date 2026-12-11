create or replace function public.get_triwulan_dashboard(p_year integer)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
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
$$;

revoke all on function public.get_triwulan_dashboard(integer) from public;
grant execute on function public.get_triwulan_dashboard(integer) to anon, authenticated;
