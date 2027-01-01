-- Wapora admin management: client status + presence + status-gated access.
-- Run in the Supabase SQL editor AFTER the earlier migrations. Safe to re-run.

-- 1) Client status lives on the workspace (workspace = client account).
alter table public.workspaces
  add column if not exists status text not null default 'active'
  check (status in ('active','trial','paused','suspended'));

-- 2) Presence: stamp of the user's last activity (for "active now").
alter table public.profiles
  add column if not exists last_active timestamptz;

-- 3) Gate ALL client data access by workspace status in one place.
--    my_workspace() returns null for a paused/suspended client, so every
--    policy that scopes by it (workspaces read, brands, connections, records)
--    yields nothing. Superadmin paths use is_superadmin() and are unaffected.
create or replace function public.my_workspace()
returns uuid language sql stable security definer set search_path = public as $$
  select p.workspace_id
  from public.profiles p
  join public.workspaces w on w.id = p.workspace_id
  where p.id = auth.uid()
    and coalesce(w.status, 'active') in ('active','trial');
$$;

-- 4) Fix the profile guard so the service role (auth.uid() is null) can assign
--    role/workspace_id when provisioning client logins; still blocks a logged-in
--    client from escalating itself.
create or replace function public.guard_profile_update()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_superadmin() then
    new.role := old.role;
    new.workspace_id := old.workspace_id;
  end if;
  return new;
end; $$;
