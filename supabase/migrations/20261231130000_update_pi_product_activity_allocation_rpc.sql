create or replace function public.update_pi_product_activity_allocation(
  p_product_id uuid,
  p_activity_id uuid,
  p_allocation_amount numeric
)
returns numeric
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  caller_id uuid := auth.uid();
  caller_role text;
  product_owner_id uuid;
  product_budget numeric(18,2);
  allocated_others numeric(18,2);
begin
  if caller_id is null then
    raise exception 'Sesi login tidak ditemukan.';
  end if;

  if p_allocation_amount is null or p_allocation_amount < 0 then
    raise exception 'Nominal alokasi tidak valid.';
  end if;

  select profile.role into caller_role
  from public.profiles profile
  where profile.id = caller_id;

  if lower(coalesce(caller_role, '')) not in ('admin', 'kepala_pusat_riset') then
    raise exception 'Akses ditolak untuk tindakan ini.';
  end if;

  select product.owner_id, product.initial_budget
  into product_owner_id, product_budget
  from public.pi_products product
  where product.id = p_product_id;

  if not found then
    raise exception 'Produk tidak ditemukan.';
  end if;

  if lower(caller_role) <> 'admin' and product_owner_id <> caller_id then
    raise exception 'Anda tidak memiliki akses untuk mengubah alokasi produk ini.';
  end if;

  if not exists (
    select 1
    from public.pi_product_activities selected
    where selected.product_id = p_product_id
      and selected.activity_id = p_activity_id
  ) then
    raise exception 'Kegiatan bukan bagian dari produk ini.';
  end if;

  select coalesce(sum(selected.allocation_amount), 0)
  into allocated_others
  from public.pi_product_activities selected
  where selected.product_id = p_product_id
    and selected.activity_id <> p_activity_id;

  if p_allocation_amount > product_budget - allocated_others then
    raise exception 'Alokasi melebihi sisa pagu. Maksimal untuk kegiatan ini Rp %.',
      greatest(0, product_budget - allocated_others);
  end if;

  update public.pi_product_activities
  set allocation_amount = p_allocation_amount
  where product_id = p_product_id
    and activity_id = p_activity_id;

  return p_allocation_amount;
end;
$$;

revoke all on function public.update_pi_product_activity_allocation(uuid, uuid, numeric) from public;
grant execute on function public.update_pi_product_activity_allocation(uuid, uuid, numeric) to authenticated;
