-- Wapora - per-brand URL inventory + index inspection results (additive). Safe to re-run.
create table if not exists public.url_inspections (
  id         uuid primary key default gen_random_uuid(),
  brand_id   uuid not null references public.brands(id) on delete cascade,
  url        text not null,
  source     text,                 -- sitemap | search | manual | both
  verdict    text,                 -- PASS / NEUTRAL / FAIL (from URL Inspection)
  coverage   text,                 -- e.g. "Submitted and indexed"
  robots     text,
  last_crawl timestamptz,
  checked_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (brand_id, url)
);
create index if not exists urlinsp_brand_idx on public.url_inspections(brand_id);
alter table public.url_inspections enable row level security;

drop policy if exists urlinsp_superadmin_all on public.url_inspections;
create policy urlinsp_superadmin_all on public.url_inspections for all
  using (public.is_superadmin()) with check (public.is_superadmin());
drop policy if exists urlinsp_member_read on public.url_inspections;
create policy urlinsp_member_read on public.url_inspections for select using (public.can_access_brand(brand_id));
drop policy if exists urlinsp_member_insert on public.url_inspections;
create policy urlinsp_member_insert on public.url_inspections for insert with check (public.can_access_brand(brand_id));
drop policy if exists urlinsp_member_update on public.url_inspections;
create policy urlinsp_member_update on public.url_inspections for update using (public.can_access_brand(brand_id)) with check (public.can_access_brand(brand_id));
drop policy if exists urlinsp_member_delete on public.url_inspections;
create policy urlinsp_member_delete on public.url_inspections for delete using (public.can_access_brand(brand_id));
