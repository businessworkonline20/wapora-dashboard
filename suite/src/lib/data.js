import { supabase } from './supabase'
import { isDemo, DEMO } from './demo'

// Brands the current user may see (RLS enforces scope: client -> own workspace,
// superadmin -> all). Returns [] until the brands table exists.
export async function listBrands() {
  if (isDemo()) return { data: DEMO.brands, error: null }
  const { data, error } = await supabase
    .from('brands')
    .select('id,name,website,workspace_id,created_at')
    .order('created_at', { ascending: true })
  if (error) return { data: [], error }
  return { data: data || [], error: null }
}

// Delete a brand (RLS: superadmin any, client own). Cascades its connections/records.
export async function deleteBrand(id) {
  if (isDemo()) return { error: null }
  const { error } = await supabase.from('brands').delete().eq('id', id)
  return { error }
}

// Delete a client workspace (superadmin only). Cascades the workspace's brands,
// connections and records; member logins are detached (workspace_id set null), not removed.
export async function deleteClient(workspaceId) {
  if (isDemo()) return { error: null }
  const { error } = await supabase.from('workspaces').delete().eq('id', workspaceId)
  return { error }
}

// Create a brand under a workspace (RLS checks the caller may write there).
export async function createBrand({ name, website, workspace_id }) {
  if (isDemo()) return { data: { id: "demo-new", name }, error: null }
  const { data, error } = await supabase
    .from('brands')
    .insert({ name, website: website || null, workspace_id })
    .select()
    .maybeSingle()
  return { data, error }
}

// Non-secret connection rows for a brand (status/config only; tokens stay server-side).
export async function listConnections(brandId) {
  if (isDemo()) return { data: DEMO.connections, error: null }
  const { data, error } = await supabase
    .from('connections')
    .select('id,provider,status,account_label,config,updated_at')
    .eq('brand_id', brandId)
  if (error) return { data: [], error }
  return { data: data || [], error: null }
}

// Full superadmin drill-down: every workspace with its brands, connections, agents, active-now.
export async function listClientsDetail() {
  if (isDemo()) return DEMO.clientsDetail()
  const [ws, profs, brs, conns] = await Promise.all([
    supabase.from('workspaces').select('id,name,created_at'),
    supabase.from('profiles').select('*'),
    supabase.from('brands').select('id,name,workspace_id'),
    supabase.from('connections').select('brand_id,provider,status'),
  ])
  const profiles = profs.data || [], brands = brs.data || [], connections = conns.data || []
  const connByBrand = {}
  for (const c of connections) (connByBrand[c.brand_id] ||= []).push(c)
  const now = Date.now(), ACTIVE = 5 * 60 * 1000
  const clients = (ws.data || []).map((w) => {
    const members = profiles.filter((p) => p.workspace_id === w.id)
    const wBrands = brands.filter((b) => b.workspace_id === w.id)
      .map((b) => ({ ...b, connections: (connByBrand[b.id] || []).filter((c) => c.status === 'connected') }))
    const activeNow = members.filter((m) => m.last_active && now - new Date(m.last_active).getTime() < ACTIVE).length
    return {
      id: w.id, name: w.name, isAdmin: members.some((m) => m.role === 'superadmin'),
      agents: members.length, activeNow, brands: wBrands,
    }
  })
  const totals = {
    clients: clients.filter((c) => !c.isAdmin).length,
    brands: clients.reduce((s, c) => s + c.brands.length, 0),
    agents: clients.reduce((s, c) => s + c.agents, 0),
    activeNow: clients.reduce((s, c) => s + c.activeNow, 0),
  }
  const err = ws.error || profs.error || brs.error || conns.error || null
  return { clients, totals, error: err }
}

// Superadmin oversight counts (RLS lets superadmin read all).
export async function adminStats() {
  if (isDemo()) return DEMO.adminStats()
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
  if (isDemo()) return { data: provider === "google" ? DEMO.conn : provider === "meta" ? DEMO.metaConn : null, error: null }
  const { data, error } = await supabase
    .from('connections')
    .select('id,provider,status,account_label,config,updated_at')
    .eq('brand_id', brandId).eq('provider', provider)
    .maybeSingle()
  return { data: data || null, error }
}

// Merge-save non-secret config (e.g. { ga4_property, gsc_site }) onto a connection.
export async function saveConnectionConfig(brandId, provider, patch) {
  if (isDemo()) return { config: { ...(DEMO.conn.config), ...patch }, error: null }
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
  if (isDemo()) return { error: null }
  const { error } = await supabase.from('connections').delete().eq('brand_id', brandId).eq('provider', provider)
  return { error }
}

// Kick off a provider's OAuth. Sends the caller's Supabase token so the backend
// can confirm brand access, then redirects to the provider's consent screen.
export async function startConnect(provider, brandId) {
  const { data: { session } } = await supabase.auth.getSession()
  const token = session?.access_token
  if (!token) return { error: 'Please sign in again.' }
  const path = provider === 'google' ? 'oauth/start' : provider === 'instagram' ? 'instagram/start' : provider === 'meta' ? 'meta/start' : provider === 'facebook' ? 'facebook/start' : null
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
  if (isDemo()) return { data: DEMO.records(kind), error: null }
  const { data, error } = await supabase
    .from('records').select('id,kind,data,created_at')
    .eq('brand_id', brandId).eq('kind', kind)
    .order('created_at', { ascending: false })
  return { data: data || [], error }
}
export async function addRecord(brandId, kind, data) {
  if (isDemo()) return { data: { id: "demo", kind, data }, error: null }
  const { data: row, error } = await supabase.from('records').insert({ brand_id: brandId, kind, data }).select().maybeSingle()
  return { data: row, error }
}
export async function updateRecord(id, data) {
  if (isDemo()) return { error: null }
  const { error } = await supabase.from('records').update({ data, updated_at: new Date().toISOString() }).eq('id', id)
  return { error }
}
export async function deleteRecord(id) {
  if (isDemo()) return { error: null }
  const { error } = await supabase.from('records').delete().eq('id', id)
  return { error }
}

// ---------- URL inventory + index inspections (Pages & indexing) ----------
export async function listInspections(brandId) {
  if (isDemo()) return { data: DEMO.inspections(), error: null }
  const { data, error } = await supabase.from('url_inspections').select('*').eq('brand_id', brandId).order('updated_at', { ascending: false })
  return { data: data || [], error }
}
// Add URLs to the inventory (sitemap discovery / manual add). Keeps existing inspection columns.
export async function addTrackedUrls(brandId, urls, source) {
  if (isDemo()) return { error: null }
  if (!urls.length) return { error: null }
  const now = new Date().toISOString()
  const rows = urls.map((u) => ({ brand_id: brandId, url: u, source, updated_at: now }))
  const { error } = await supabase.from('url_inspections').upsert(rows, { onConflict: 'brand_id,url' })
  return { error }
}
// Save one inspection result (keeps source).
export async function saveInspection(brandId, url, fields) {
  if (isDemo()) return { error: null }
  const row = { brand_id: brandId, url, ...fields, checked_at: new Date().toISOString(), updated_at: new Date().toISOString() }
  const { error } = await supabase.from('url_inspections').upsert(row, { onConflict: 'brand_id,url' })
  return { error }
}

// ---------- connector snapshots (imported aggregate reports) ----------
export async function listSnapshots(brandId) {
  if (isDemo()) return { data: DEMO.snapshots(), error: null }
  const { data, error } = await supabase
    .from('connector_snapshots').select('id,provider,start_date,end_date,currency,metrics,imported_at')
    .eq('brand_id', brandId).order('imported_at', { ascending: false })
  return { data: data || [], error }
}
export async function importSnapshot(brandId, provider, { start_date, end_date, currency, metrics }) {
  if (isDemo()) return { error: null }
  const row = { brand_id: brandId, provider, start_date, end_date, currency: currency || null, metrics, imported_at: new Date().toISOString() }
  const { error } = await supabase.from('connector_snapshots')
    .upsert(row, { onConflict: 'brand_id,provider,start_date,end_date' })
  return { error }
}
export async function deleteSnapshot(id) {
  if (isDemo()) return { error: null }
  const { error } = await supabase.from('connector_snapshots').delete().eq('id', id)
  return { error }
}

export const PROVIDERS = [
  { id: 'google', label: 'Google', note: 'Search Console + Analytics', live: true },
  { id: 'instagram', label: 'Instagram', note: 'Instagram professional account', live: true },
  { id: 'facebook', label: 'Facebook', note: 'Facebook Pages (organic)', live: true },
  { id: 'meta', label: 'Meta Ads', note: 'Facebook & Instagram ad accounts (ads_read)', live: true },
  { id: 'youtube', label: 'YouTube', note: 'Channel analytics', live: false },
  { id: 'linkedin', label: 'LinkedIn', note: 'Pages + ads', live: false },
]
