alter table public.profiles
  add column if not exists visible_logbook_years integer[];

create table if not exists public.logbook_year_settings (
  id boolean primary key default true check (id),
  global_years integer[] not null default '{}',
  updated_at timestamptz not null default now()
);

insert into public.logbook_year_settings (id, global_years)
select
  true,
  coalesce(
    array_agg(distinct tahun_pelaksanaan order by tahun_pelaksanaan)
      filter (where tahun_pelaksanaan between 2000 and 2100),
    array[extract(year from now())::integer]
  )
from public.activities
on conflict (id) do nothing;

alter table public.logbook_year_settings enable row level security;
grant select on public.logbook_year_settings to authenticated;

create policy "Authenticated users can read logbook year settings"
  on public.logbook_year_settings
  for select
  to authenticated
  using (true);

create or replace function public.get_available_logbook_years()
returns integer[]
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  years integer[];
begin
  if not exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  ) then
    raise exception 'Hanya admin yang dapat melihat pilihan tahun admin.';
  end if;

  select coalesce(
    array_agg(distinct tahun_pelaksanaan order by tahun_pelaksanaan)
      filter (where tahun_pelaksanaan between 2000 and 2100),
    '{}'::integer[]
  )
  into years
  from public.activities;

  return years;
end;
$$;

create or replace function public.set_global_logbook_years(p_years integer[])
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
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

create or replace function public.set_researcher_logbook_years(
  p_researcher_id uuid,
  p_years integer[]
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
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

revoke all on function public.set_global_logbook_years(integer[]) from public;
revoke all on function public.set_researcher_logbook_years(uuid, integer[]) from public;
revoke all on function public.get_available_logbook_years() from public;
grant execute on function public.set_global_logbook_years(integer[]) to authenticated;
grant execute on function public.set_researcher_logbook_years(uuid, integer[]) to authenticated;
grant execute on function public.get_available_logbook_years() to authenticated;
