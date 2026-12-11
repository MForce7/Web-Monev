create table if not exists public.logbook_dropdown_settings (
  id text primary key check (id = 'global'),
  settings jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);

alter table public.logbook_dropdown_settings enable row level security;

grant select, insert, update on public.logbook_dropdown_settings to authenticated;

create policy "Authenticated users can read global logbook dropdown settings"
  on public.logbook_dropdown_settings
  for select
  to authenticated
  using (true);

create policy "Admins can insert global logbook dropdown settings"
  on public.logbook_dropdown_settings
  for insert
  to authenticated
  with check (
    id = 'global'
    and public.is_admin()
  );

create policy "Admins can update global logbook dropdown settings"
  on public.logbook_dropdown_settings
  for update
  to authenticated
  using (public.is_admin())
  with check (
    id = 'global'
    and public.is_admin()
  );

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1
       from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'logbook_dropdown_settings'
     ) then
    execute 'alter publication supabase_realtime add table public.logbook_dropdown_settings';
  end if;
end;
$$;

notify pgrst, 'reload schema';
