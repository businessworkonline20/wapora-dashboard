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

// One connection row for a brand+provider (status/config; never tokens).
export async function getConnection(brandId, provider) {
  const { data, error } = await supabase
    .from('connections')
    .select('id,provider,status,account_label,config,updated_at')
    .eq('brand_id', brandId).eq('provider', provider)
    .maybeSingle()
  return { data: data || null, error }
}

// Merge-save non-secret config (e.g. { ga4_property, gsc_site }) onto a connection.
export async function saveConnectionConfig(brandId, provider, patch) {
  const { data: existing } = await getConnection(brandId, provider)
  const config = { ...(existing?.config || {}), ...patch }
  const { error } = await supabase
    .from('connections')
    .update({ config, updated_at: new Date().toISOString() })
    .eq('brand_id', brandId).eq('provider', provider)
  return { config, error }
}

// Delete a brand's connection (RLS lets brand members do this; cascade removes the secret).
export async function disconnect(provider, brandId) {
  const { error } = await supabase.from('connections').delete().eq('brand_id', brandId).eq('provider', provider)
  return { error }
}

// Kick off a provider's OAuth. Sends the caller's Supabase token so the backend
// can confirm brand access, then redirects to the provider's consent screen.
export async function startConnect(provider, brandId) {
  const { data: { session } } = await supabase.auth.getSession()
  const token = session?.access_token
  if (!token) return { error: 'Please sign in again.' }
  const path = provider === 'google' ? 'oauth/start' : provider === 'instagram' ? 'instagram/start' : null
  if (!path) return { error: 'Coming soon.' }
  try {
    const r = await fetch('/api/' + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({ brand_id: brandId }),
    })
    const j = await r.json().catch(() => ({}))
    if (j.url) { window.location.href = j.url; return {} }
    return { error: j.error || 'Could not start the connection.' }
  } catch (e) {
    return { error: 'Network error starting the connection.' }
  }
}

// ---------- per-brand records (content / competitor / geo / task) ----------
export async function listRecords(brandId, kind) {
  const { data, error } = await supabase
    .from('records').select('id,kind,data,created_at')
    .eq('brand_id', brandId).eq('kind', kind)
    .order('created_at', { ascending: false })
  return { data: data || [], error }
}
export async function addRecord(brandId, kind, data) {
  const { data: row, error } = await supabase.from('records').insert({ brand_id: brandId, kind, data }).select().maybeSingle()
  return { data: row, error }
}
export async function updateRecord(id, data) {
  const { error } = await supabase.from('records').update({ data, updated_at: new Date().toISOString() }).eq('id', id)
  return { error }
}
export async function deleteRecord(id) {
  const { error } = await supabase.from('records').delete().eq('id', id)
  return { error }
}

// ---------- connector snapshots (imported aggregate reports) ----------
export async function listSnapshots(brandId) {
  const { data, error } = await supabase
    .from('connector_snapshots').select('id,provider,start_date,end_date,currency,metrics,imported_at')
    .eq('brand_id', brandId).order('imported_at', { ascending: false })
  return { data: data || [], error }
}
export async function importSnapshot(brandId, provider, { start_date, end_date, currency, metrics }) {
  const row = { brand_id: brandId, provider, start_date, end_date, currency: currency || null, metrics, imported_at: new Date().toISOString() }
  const { error } = await supabase.from('connector_snapshots')
    .upsert(row, { onConflict: 'brand_id,provider,start_date,end_date' })
  return { error }
}
export async function deleteSnapshot(id) {
  const { error } = await supabase.from('connector_snapshots').delete().eq('id', id)
  return { error }
}

export const PROVIDERS = [
  { id: 'google', label: 'Google', note: 'Search Console + Analytics', live: true },
  { id: 'instagram', label: 'Instagram', note: 'Instagram professional account', live: true },
  { id: 'youtube', label: 'YouTube', note: 'Channel analytics', live: false },
  { id: 'linkedin', label: 'LinkedIn', note: 'Pages + ads', live: false },
]
