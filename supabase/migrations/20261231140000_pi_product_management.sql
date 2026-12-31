alter table public.pi_products
  drop constraint if exists pi_products_owner_id_key;

create or replace function public.get_pi_researcher_activities()
returns table (
  researcher_id uuid,
  full_name text,
  unit_kerja text,
  activity_id uuid,
  activity_title text,
  activity_year integer
)
language plpgsql
stable
security definer
set search_path = public, auth
as $$
declare
  caller_role text;
begin
  if auth.uid() is null then
    raise exception 'Sesi login tidak ditemukan.';
  end if;

  select profile.role into caller_role
  from public.profiles profile
  where profile.id = auth.uid();

  if lower(coalesce(caller_role, '')) not in ('admin', 'kepala_pusat_riset') then
    raise exception 'Akses ditolak untuk melihat daftar aktivitas periset.';
  end if;

  return query
  select profile.id, coalesce(profile.full_name, ''), coalesce(profile.unit_kerja, ''),
    activity.id, coalesce(activity.judul_aktivitas, ''), activity.tahun_pelaksanaan
  from public.activities activity
  join public.profiles profile on profile.id = activity.owner_id
  where profile.role = 'researcher'
  order by profile.full_name, activity.judul_aktivitas, activity.id;
end;
$$;

create or replace function public.save_pi_product(
  p_product_id uuid,
  p_title text,
  p_period_year integer,
  p_initial_budget numeric,
  p_activity_ids uuid[]
)
returns uuid
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  caller_id uuid := auth.uid();
  caller_role text;
  saved_product_id uuid;
  unique_activity_ids uuid[];
  valid_activity_count integer;
  allocated_selected numeric(18,2);
begin
  if caller_id is null then
    raise exception 'Sesi login tidak ditemukan.';
  end if;
  if nullif(trim(p_title), '') is null then
    raise exception 'Judul produk wajib diisi.';
  end if;
  if p_period_year is null or p_period_year < 2000 or p_period_year > 2100 then
    raise exception 'Periode produk tidak valid.';
  end if;
  if p_initial_budget is null or p_initial_budget < 0 then
    raise exception 'Pagu anggaran tidak valid.';
  end if;

  select profile.role into caller_role
  from public.profiles profile
  where profile.id = caller_id;
  if lower(coalesce(caller_role, '')) <> 'kepala_pusat_riset' then
    raise exception 'Akses ditolak untuk mengelola produk.';
  end if;

  select coalesce(array_agg(distinct activity_id), '{}'::uuid[])
  into unique_activity_ids
  from unnest(coalesce(p_activity_ids, '{}'::uuid[])) as ids(activity_id);
  if cardinality(unique_activity_ids) = 0 then
    raise exception 'Pilih setidaknya satu aktivitas periset.';
  end if;

  select count(*) into valid_activity_count
  from public.activities activity
  join public.profiles profile on profile.id = activity.owner_id
  where activity.id = any(unique_activity_ids)
    and profile.role = 'researcher';
  if valid_activity_count <> cardinality(unique_activity_ids) then
    raise exception 'Pilihan berisi aktivitas yang tidak valid atau bukan milik periset.';
  end if;

  if p_product_id is null then
    insert into public.pi_products (owner_id, title, period_year, initial_budget)
    values (caller_id, trim(p_title), p_period_year, p_initial_budget)
    returning id into saved_product_id;
  else
    select product.id into saved_product_id
    from public.pi_products product
    where product.id = p_product_id and product.owner_id = caller_id
    for update;
    if not found then
      raise exception 'Produk tidak ditemukan atau bukan milik akun ini.';
    end if;

    select coalesce(sum(selected.allocation_amount), 0)
    into allocated_selected
    from public.pi_product_activities selected
    where selected.product_id = saved_product_id
      and selected.activity_id = any(unique_activity_ids);
    if allocated_selected > p_initial_budget then
      raise exception 'Pagu tidak dapat lebih kecil dari total alokasi aktivitas terpilih.';
    end if;

    update public.pi_products
    set title = trim(p_title), period_year = p_period_year, initial_budget = p_initial_budget
    where id = saved_product_id;
  end if;

  update public.pi_product_members member
  set allocation_amount = 0
  where member.product_id = saved_product_id
    and not exists (
      select 1 from public.activities activity
      where activity.id = any(unique_activity_ids)
        and activity.owner_id = member.researcher_id
    );

  delete from public.pi_product_activities selected
  where selected.product_id = saved_product_id
    and not (selected.activity_id = any(unique_activity_ids));

  insert into public.pi_product_activities (product_id, activity_id, researcher_id)
  select saved_product_id, activity.id, activity.owner_id
  from public.activities activity
  where activity.id = any(unique_activity_ids)
  on conflict (product_id, activity_id) do nothing;

  insert into public.pi_product_members (product_id, researcher_id)
  select saved_product_id, activity.owner_id
  from public.activities activity
  where activity.id = any(unique_activity_ids)
  on conflict (product_id, researcher_id) do nothing;

  -- Alokasi saat ini hanya disimpan per aktivitas.
  update public.pi_product_members
  set allocation_amount = 0
  where product_id = saved_product_id;

  delete from public.pi_product_members member
  where member.product_id = saved_product_id
    and not exists (
      select 1 from public.activities activity
      where activity.id = any(unique_activity_ids)
        and activity.owner_id = member.researcher_id
    );

  return saved_product_id;
end;
$$;

revoke all on function public.get_pi_researcher_activities() from public;
grant execute on function public.get_pi_researcher_activities() to authenticated;
revoke all on function public.save_pi_product(uuid, text, integer, numeric, uuid[]) from public;
grant execute on function public.save_pi_product(uuid, text, integer, numeric, uuid[]) to authenticated;
