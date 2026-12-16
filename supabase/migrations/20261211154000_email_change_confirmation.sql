create table if not exists public.pending_email_changes (
  user_id uuid primary key references auth.users(id) on delete cascade,
  new_email text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

alter table public.pending_email_changes enable row level security;

revoke all on table public.pending_email_changes from anon, authenticated;

