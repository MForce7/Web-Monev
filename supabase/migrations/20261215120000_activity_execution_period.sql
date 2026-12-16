alter table public.activities
  add column if not exists bulan_mulai_pelaksanaan date,
  add column if not exists bulan_selesai_pelaksanaan date;

update public.activities
set bulan_mulai_pelaksanaan = make_date(tahun_pelaksanaan, 1, 1),
    bulan_selesai_pelaksanaan = make_date(tahun_pelaksanaan, 12, 1)
where bulan_mulai_pelaksanaan is null or bulan_selesai_pelaksanaan is null;

alter table public.activities
  alter column bulan_mulai_pelaksanaan set not null,
  alter column bulan_selesai_pelaksanaan set not null,
  alter column bulan_mulai_pelaksanaan drop default,
  alter column bulan_selesai_pelaksanaan drop default,
  add constraint activities_execution_period_valid
    check (bulan_mulai_pelaksanaan <= bulan_selesai_pelaksanaan);

create or replace function public.set_activity_execution_period_defaults()
returns trigger
language plpgsql
set search_path = ''
as $$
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

create trigger activities_execution_period_defaults
before insert or update on public.activities
for each row execute function public.set_activity_execution_period_defaults();

alter table public.monthly_reports
  add column if not exists tahun integer;

update public.monthly_reports mr
set tahun = a.tahun_pelaksanaan
from public.activities a
where mr.activity_id = a.id and mr.tahun is null;

alter table public.monthly_reports alter column tahun set not null;

do $$
declare c record;
begin
  for c in
    select conname
    from pg_constraint
    where conrelid = 'public.monthly_reports'::regclass
      and contype = 'u'
      and pg_get_constraintdef(oid) like '%(activity_id, bulan)%'
  loop
    execute format('alter table public.monthly_reports drop constraint %I', c.conname);
  end loop;

  for c in
    select i.indexrelid::regclass as index_name
    from pg_index i
    where i.indrelid = 'public.monthly_reports'::regclass
      and i.indisunique
      and not i.indisprimary
      and pg_get_indexdef(i.indexrelid) like '%(activity_id, bulan)%'
      and not exists (select 1 from pg_constraint c2 where c2.conindid = i.indexrelid)
  loop
    execute format('drop index %s', c.index_name);
  end loop;
end $$;

create unique index if not exists monthly_reports_activity_year_month_unique
  on public.monthly_reports (activity_id, tahun, bulan);

create index if not exists activities_execution_period_idx
  on public.activities (bulan_mulai_pelaksanaan, bulan_selesai_pelaksanaan);

create or replace function public.get_available_logbook_years()
returns integer[]
language plpgsql
security definer
set search_path = public, pg_temp
as $$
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
