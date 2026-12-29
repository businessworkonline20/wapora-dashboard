import { supabase } from './supabase'

// Brands the current user may see (RLS enforces scope: client -> own workspace,
// superadmin -> all). Returns [] until the brands table exists.
export async function listBrands() {
  const { data, error } = await supabase
    .from('brands')
    .select('id,name,website,workspace_id,created_at')
    .order('created_at', { ascending: true })
  if (error) return { data: [], error }
  return { data: data || [], error: null }
}

// Create a brand under a workspace (RLS checks the caller may write there).
export async function createBrand({ name, website, workspace_id }) {
  const { data, error } = await supabase
    .from('brands')
    .insert({ name, website: website || null, workspace_id })
    .select()
    .maybeSingle()
  return { data, error }
}

// Non-secret connection rows for a brand (status/config only; tokens stay server-side).
export async function listConnections(brandId) {
  const { data, error } = await supabase
    .from('connections')
    .select('id,provider,status,account_label,config,updated_at')
    .eq('brand_id', brandId)
  if (error) return { data: [], error }
  return { data: data || [], error: null }
}

// Superadmin oversight counts (RLS lets superadmin read all).
export async function adminStats() {
  const [clients, brands, agents] = await Promise.all([
    supabase.from('workspaces').select('id', { count: 'exact', head: true }),
    supabase.from('brands').select('id', { count: 'exact', head: true }),
    supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'client'),
  ])
  return {
    clients: clients.count ?? 0,
    brands: brands.count ?? 0,
    agents: agents.count ?? 0,
  }
}

export const PROVIDERS = [
  { id: 'google', label: 'Google', note: 'Search Console + Analytics' },
  { id: 'meta', label: 'Meta / Instagram', note: 'Facebook Pages + Instagram' },
  { id: 'youtube', label: 'YouTube', note: 'Channel analytics' },
  { id: 'linkedin', label: 'LinkedIn', note: 'Pages + ads' },
]
