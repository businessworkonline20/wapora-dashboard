-- Wapora Marketing Suite - per-brand records + connector snapshots (additive)
-- Run in the Supabase SQL editor after supabase_brands.sql. Safe to re-run.

-- ============================================================
-- RECORDS: per-brand manual records (content briefs, competitors, AI-visibility
-- evidence, tasks). One table, discriminated by `kind`.
-- ============================================================
create table if not exists public.records (
  id         uuid primary key default gen_random_uuid(),
  brand_id   uuid not null references public.brands(id) on delete cascade,
  kind       text not null check (kind in ('content','competitor','geo','task')),
  data       jsonb not null default '{}'::jsonb,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists records_brand_kind_idx on public.records(brand_id, kind);
alter table public.records enable row level security;

drop policy if exists records_superadmin_all on public.records;
create policy records_superadmin_all on public.records for all
  using (public.is_superadmin()) with check (public.is_superadmin());

drop policy if exists records_member_read on public.records;
create policy records_member_read on public.records for select using (public.can_access_brand(brand_id));
drop policy if exists records_member_insert on public.records;
create policy records_member_insert on public.records for insert with check (public.can_access_brand(brand_id));
drop policy if exists records_member_update on public.records;
create policy records_member_update on public.records for update using (public.can_access_brand(brand_id)) with check (public.can_access_brand(brand_id));
drop policy if exists records_member_delete on public.records;
create policy records_member_delete on public.records for delete using (public.can_access_brand(brand_id));

-- ============================================================
-- CONNECTOR SNAPSHOTS: normalized aggregate reports imported per brand/provider/
-- exact date interval (the 18-adapter registry). Idempotent per interval.
-- ============================================================
create table if not exists public.connector_snapshots (
  id         uuid primary key default gen_random_uuid(),
  brand_id   uuid not null references public.brands(id) on delete cascade,
  provider   text not null,
  start_date date not null,
  end_date   date not null,
  currency   text,
  metrics    jsonb not null default '{}'::jsonb,
  imported_by uuid default auth.uid(),
  imported_at timestamptz not null default now(),
  unique (brand_id, provider, start_date, end_date)
);
create index if not exists connsnap_brand_idx on public.connector_snapshots(brand_id, provider);
alter table public.connector_snapshots enable row level security;

drop policy if exists snap_superadmin_all on public.connector_snapshots;
create policy snap_superadmin_all on public.connector_snapshots for all
  using (public.is_superadmin()) with check (public.is_superadmin());

drop policy if exists snap_member_read on public.connector_snapshots;
create policy snap_member_read on public.connector_snapshots for select using (public.can_access_brand(brand_id));
drop policy if exists snap_member_insert on public.connector_snapshots;
create policy snap_member_insert on public.connector_snapshots for insert with check (public.can_access_brand(brand_id));
drop policy if exists snap_member_update on public.connector_snapshots;
create policy snap_member_update on public.connector_snapshots for update using (public.can_access_brand(brand_id)) with check (public.can_access_brand(brand_id));
drop policy if exists snap_member_delete on public.connector_snapshots;
create policy snap_member_delete on public.connector_snapshots for delete using (public.can_access_brand(brand_id));
