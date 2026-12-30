alter table public.profiles
  drop constraint if exists profiles_role_check;

alter table public.profiles
  add constraint profiles_role_check
  check (role = any (array['researcher'::text, 'admin'::text, 'PI_Produk'::text]));
