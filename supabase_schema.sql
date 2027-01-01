-- Wapora Marketing Suite: auth + multi-tenant schema
-- Run in Supabase SQL editor (project: wapora-marketing-suite)

create extension if not exists pgcrypto;

-- One workspace per client
create table if not exists public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  website text,
  created_at timestamptz not null default now(),
  created_by uuid
);

-- One profile per auth user
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  role text not null default 'client' check (role in ('superadmin','client')),
  workspace_id uuid references public.workspaces(id) on delete set null,
  must_change_password boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.workspaces enable row level security;
alter table public.profiles  enable row level security;

-- Helpers (security definer, owned by postgres -> bypass RLS -> no recursion)
create or replace function public.is_superadmin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.profiles where id = auth.uid() and role = 'superadmin');
$$;

create or replace function public.my_workspace()
returns uuid language sql stable security definer set search_path = public as $$
  select workspace_id from public.profiles where id = auth.uid();
$$;

-- profiles RLS
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select
  using ( id = auth.uid() or public.is_superadmin() );

drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update
  using ( id = auth.uid() or public.is_superadmin() )
  with check ( id = auth.uid() or public.is_superadmin() );

drop policy if exists profiles_insert on public.profiles;
create policy profiles_insert on public.profiles for insert
  with check ( public.is_superadmin() );

-- workspaces RLS
drop policy if exists ws_superadmin_all on public.workspaces;
create policy ws_superadmin_all on public.workspaces for all
  using ( public.is_superadmin() ) with check ( public.is_superadmin() );

drop policy if exists ws_client_read on public.workspaces;
create policy ws_client_read on public.workspaces for select
  using ( id = public.my_workspace() );

-- Stop clients from escalating role / switching workspace on self-update
create or replace function public.guard_profile_update()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- Only guard a logged-in non-superadmin (a client trying to escalate itself).
  -- The service role (edge function) has auth.uid() = null and must be able to
  -- assign role/workspace_id when provisioning client logins.
  if auth.uid() is not null and not public.is_superadmin() then
    new.role := old.role;
    new.workspace_id := old.workspace_id;
  end if;
  return new;
end; $$;

drop trigger if exists profiles_guard on public.profiles;
create trigger profiles_guard before update on public.profiles
  for each row execute function public.guard_profile_update();

-- Auto-create a profile on new auth user; the owner email is auto-superadmin
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, role)
  values (
    new.id,
    new.email,
    case when lower(new.email) = 'businessworkonline20@gmail.com' then 'superadmin' else 'client' end
  )
  on conflict (id) do update set email = excluded.email;
  return new;
end; $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();
