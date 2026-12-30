create table if not exists public.pi_product_activities (
  product_id uuid not null references public.pi_products(id) on delete cascade,
  activity_id uuid not null references public.activities(id) on delete cascade,
  researcher_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (product_id, activity_id)
);

insert into public.pi_product_activities (product_id, activity_id, researcher_id)
select member.product_id, activity.id, activity.owner_id
from public.pi_product_members member
join public.activities activity on activity.owner_id = member.researcher_id
on conflict (product_id, activity_id) do nothing;

alter table public.pi_product_activities enable row level security;
grant select on public.pi_product_activities to authenticated;

create policy "Kepala Pusat Riset membaca kegiatan produk" on public.pi_product_activities
  for select to authenticated using (
    public.is_admin() or exists (
      select 1 from public.pi_products product
      where product.id = product_id and product.owner_id = auth.uid()
    )
  );

drop policy if exists "PI Produk membaca aktivitas anggota" on public.activities;
create policy "Kepala Pusat Riset membaca kegiatan terpilih" on public.activities
  for select to authenticated using (
    exists (select 1 from public.pi_product_activities selected
      join public.pi_products product on product.id = selected.product_id
      where selected.activity_id = activities.id and product.owner_id = auth.uid())
  );

drop policy if exists "PI Produk membaca logbook anggota" on public.monthly_reports;
create policy "Kepala Pusat Riset membaca logbook kegiatan terpilih" on public.monthly_reports
  for select to authenticated using (
    exists (select 1 from public.pi_product_activities selected
      join public.pi_products product on product.id = selected.product_id
      join public.activities activity on activity.id = selected.activity_id
      where activity.id = monthly_reports.activity_id and product.owner_id = auth.uid())
  );

drop policy if exists "PI Produk membaca target anggota" on public.target_outputs;
create policy "Kepala Pusat Riset membaca target kegiatan terpilih" on public.target_outputs
  for select to authenticated using (
    exists (select 1 from public.pi_product_activities selected
      join public.pi_products product on product.id = selected.product_id
      where selected.activity_id = target_outputs.activity_id and product.owner_id = auth.uid())
  );

drop policy if exists "PI Produk membaca lampiran anggota" on public.support_files;
create policy "Kepala Pusat Riset membaca lampiran kegiatan terpilih" on public.support_files
  for select to authenticated using (
    exists (select 1 from public.monthly_reports report
      join public.pi_product_activities selected on selected.activity_id = report.activity_id
      join public.pi_products product on product.id = selected.product_id
      where report.id = support_files.monthly_report_id and product.owner_id = auth.uid())
  );
