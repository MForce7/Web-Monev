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

revoke all on function public.get_completion_leaderboard(integer) from public;
grant execute on function public.get_completion_leaderboard(integer) to anon, authenticated;

notify pgrst, 'reload schema';
