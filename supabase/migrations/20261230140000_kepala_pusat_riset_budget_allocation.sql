alter table public.profiles
  drop constraint if exists profiles_role_check;

update public.profiles
set role = 'Kepala_Pusat_Riset'
where role = 'PI_Produk';

alter table public.profiles
  add constraint profiles_role_check
  check (role = any (array['researcher'::text, 'admin'::text, 'Kepala_Pusat_Riset'::text]));

alter table public.pi_product_members
  add column if not exists allocation_amount numeric(18,2) not null default 0
  check (allocation_amount >= 0);
