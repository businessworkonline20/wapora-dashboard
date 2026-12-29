-- Wapora Marketing Suite - brands + per-brand connections (additive migration)
-- Model: workspace = client account. A client can have MANY brands.
--        Each brand holds its own connected accounts (Google, Meta, YouTube, LinkedIn).
--        Both superadmin and the client's own users can connect a brand.
-- Run in the Supabase SQL editor AFTER supabase_schema.sql. Safe to re-run.

-- ============================================================
-- BRANDS  (a workspace has many brands)
-- ============================================================
create table if not exists public.brands (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name         text not null,
  website      text,
  created_at   timestamptz not null default now(),
  created_by   uuid default auth.uid()
);
create index if not exists brands_workspace_idx on public.brands(workspace_id);
alter table public.brands enable row level security;

-- helper: may the current user touch this brand?
create or replace function public.can_access_brand(b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists(
    select 1 from public.brands
    where id = b and (public.is_superadmin() or workspace_id = public.my_workspace())
  );
$$;

drop policy if exists brands_superadmin_all on public.brands;
create policy brands_superadmin_all on public.brands for all
  using (public.is_superadmin()) with check (public.is_superadmin());

drop policy if exists brands_client_read on public.brands;
create policy brands_client_read on public.brands for select
  using (workspace_id = public.my_workspace());

drop policy if exists brands_client_insert on public.brands;
create policy brands_client_insert on public.brands for insert
  with check (workspace_id = public.my_workspace());

drop policy if exists brands_client_update on public.brands;
create policy brands_client_update on public.brands for update
  using (workspace_id = public.my_workspace())
  with check (workspace_id = public.my_workspace());

drop policy if exists brands_client_delete on public.brands;
create policy brands_client_delete on public.brands for delete
  using (workspace_id = public.my_workspace());

-- ============================================================
-- CONNECTIONS  (non-secret status, readable by the brand's members)
-- One row per (brand, provider). Holds only NON-secret config.
-- ============================================================
create table if not exists public.connections (
  id            uuid primary key default gen_random_uuid(),
  brand_id      uuid not null references public.brands(id) on delete cascade,
  provider      text not null check (provider in ('google','meta','instagram','youtube','linkedin')),
  status        text not null default 'connected' check (status in ('connected','error','revoked')),
  account_label text,                              -- e.g. GA4 property, IG @username
  config        jsonb not null default '{}'::jsonb, -- NON-secret settings only (property ids, usernames)
  connected_by  uuid default auth.uid(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (brand_id, provider)
);
create index if not exists connections_brand_idx on public.connections(brand_id);
alter table public.connections enable row level security;

drop policy if exists conn_superadmin_all on public.connections;
create policy conn_superadmin_all on public.connections for all
  using (public.is_superadmin()) with check (public.is_superadmin());

-- both admin and the client's own users may view and manage their brand's connections
drop policy if exists conn_member_read on public.connections;
create policy conn_member_read on public.connections for select
  using (public.can_access_brand(brand_id));

drop policy if exists conn_member_insert on public.connections;
create policy conn_member_insert on public.connections for insert
  with check (public.can_access_brand(brand_id));

drop policy if exists conn_member_update on public.connections;
create policy conn_member_update on public.connections for update
  using (public.can_access_brand(brand_id)) with check (public.can_access_brand(brand_id));

drop policy if exists conn_member_delete on public.connections;
create policy conn_member_delete on public.connections for delete
  using (public.can_access_brand(brand_id));

-- ============================================================
-- CONNECTION SECRETS  (OAuth tokens - NEVER exposed to the browser)
-- RLS is ON with NO policies, so only the service_role key (the server /api
-- functions) can read or write. Clients and anon can never read tokens.
-- ============================================================
create table if not exists public.connection_secrets (
  connection_id uuid primary key references public.connections(id) on delete cascade,
  data          jsonb not null default '{}'::jsonb,  -- refresh_token, access_token, expiry, etc.
  updated_at    timestamptz not null default now()
);
alter table public.connection_secrets enable row level security;
-- (intentionally no policies: token rows are service-role only)
