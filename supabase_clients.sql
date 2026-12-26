-- Wapora Marketing Suite: client accounts (multi-workspace, multi-agent)
-- A client = an account with a name + status; has many workspaces and many agents.

create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  status text not null default 'active' check (status in ('active','trial','paused','suspended')),
  created_at timestamptz not null default now(),
  created_by uuid
);
alter table public.clients enable row level security;

alter table public.workspaces add column if not exists client_id uuid references public.clients(id) on delete cascade;
alter table public.profiles   add column if not exists client_id uuid references public.clients(id) on delete set null;

create or replace function public.my_client()
returns uuid language sql stable security definer set search_path = public as $$
  select client_id from public.profiles where id = auth.uid();
$$;

create or replace function public.my_client_active()
returns boolean language sql stable security definer set search_path = public as $$
  select exists(
    select 1 from public.clients c
    join public.profiles p on p.client_id = c.id
    where p.id = auth.uid() and c.status in ('active','trial')
  );
$$;

drop policy if exists clients_superadmin_all on public.clients;
create policy clients_superadmin_all on public.clients for all
  using ( public.is_superadmin() ) with check ( public.is_superadmin() );

drop policy if exists clients_self_read on public.clients;
create policy clients_self_read on public.clients for select
  using ( id = public.my_client() );

-- An agent sees all of their client's workspaces, only while the client is active/trial.
drop policy if exists ws_client_read on public.workspaces;
create policy ws_client_read on public.workspaces for select
  using ( client_id = public.my_client() and public.my_client_active() );
