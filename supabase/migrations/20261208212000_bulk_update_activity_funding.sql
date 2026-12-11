create or replace function public.admin_bulk_update_activity_funding(
  p_activity_ids uuid[],
  p_kategori_pendanaan text,
  p_unit_pengampu_difa text,
  p_program_skema_pendanaan text
)
returns table(updated_activity_count bigint, updated_account_count bigint)
language plpgsql
security definer
set search_path = ''
as $$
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

revoke all on function public.admin_bulk_update_activity_funding(uuid[], text, text, text)
  from public, anon, authenticated;
grant execute on function public.admin_bulk_update_activity_funding(uuid[], text, text, text)
  to service_role;
