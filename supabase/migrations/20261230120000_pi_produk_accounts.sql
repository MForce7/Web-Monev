create table if not exists public.pi_products (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references public.profiles(id) on delete cascade,
  title text not null,
  period_year integer not null check (period_year between 2000 and 2100),
  initial_budget numeric(18,2) not null default 0 check (initial_budget >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.pi_product_members (
  product_id uuid not null references public.pi_products(id) on delete cascade,
  researcher_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (product_id, researcher_id)
);

alter table public.pi_products enable row level security;
alter table public.pi_product_members enable row level security;
grant select on public.pi_products, public.pi_product_members to authenticated;

create policy "PI Produk membaca produknya" on public.pi_products
  for select to authenticated using (owner_id = auth.uid() or public.is_admin());
create policy "PI Produk membaca anggotanya" on public.pi_product_members
  for select to authenticated using (
    public.is_admin() or exists (
      select 1 from public.pi_products p where p.id = product_id and p.owner_id = auth.uid()
    )
  );

create policy "PI Produk membaca profil anggota" on public.profiles
  for select to authenticated using (
    exists (select 1 from public.pi_product_members m
      join public.pi_products p on p.id = m.product_id
      where m.researcher_id = profiles.id and p.owner_id = auth.uid())
  );

create policy "PI Produk membaca aktivitas anggota" on public.activities
  for select to authenticated using (
    exists (select 1 from public.pi_product_members m
      join public.pi_products p on p.id = m.product_id
      where m.researcher_id = activities.owner_id and p.owner_id = auth.uid())
  );

create policy "PI Produk membaca logbook anggota" on public.monthly_reports
  for select to authenticated using (
    exists (select 1 from public.pi_product_members m
      join public.pi_products p on p.id = m.product_id
      where m.researcher_id = monthly_reports.owner_id and p.owner_id = auth.uid())
  );

create policy "PI Produk membaca target anggota" on public.target_outputs
  for select to authenticated using (
    exists (select 1 from public.activities a
      join public.pi_product_members m on m.researcher_id = a.owner_id
      join public.pi_products p on p.id = m.product_id
      where a.id = target_outputs.activity_id and p.owner_id = auth.uid())
  );

create policy "PI Produk membaca lampiran anggota" on public.support_files
  for select to authenticated using (
    exists (select 1 from public.monthly_reports mr
      join public.activities a on a.id = mr.activity_id
      join public.pi_product_members m on m.researcher_id = a.owner_id
      join public.pi_products p on p.id = m.product_id
      where mr.id = support_files.monthly_report_id and p.owner_id = auth.uid())
  );
