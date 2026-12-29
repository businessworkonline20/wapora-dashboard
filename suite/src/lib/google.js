// Per-brand Google data layer. Every call goes through /api/google, which attaches
// the brand's own OAuth token server-side. The browser never sees a token.
// Rules from the spec: show a dash for unavailable, never a fabricated zero;
// dates display DD-MMM-YY but the API uses YYYY-MM-DD; default range ends 3 days
// back (Google reporting latency).
import { supabase } from './supabase'

async function proxy(brandId, url, body) {
  const { data: { session } } = await supabase.auth.getSession()
  const token = session?.access_token
  if (!token) throw new Error('Session expired. Sign in again.')
  const r = await fetch('/api/google', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify({ brand_id: brandId, url, ...(body ? { body } : {}) }),
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j.error || `Request failed (${r.status})`)
  return j
}

// ---------- dates ----------
const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
export const iso = (d) => d.toISOString().slice(0, 10)
export function ddmmmyy(input) {
  const d = typeof input === 'string' ? new Date(input + 'T00:00:00') : input
  const yy = String(d.getFullYear()).slice(2)
  return `${String(d.getDate()).padStart(2, '0')}-${MONTHS[d.getMonth()]}-${yy}`
}
// End three days before today; presets count back from there.
export function defaultRange(days = 28) {
  const end = new Date(); end.setDate(end.getDate() - 3)
  const start = new Date(end); start.setDate(start.getDate() - (days - 1))
  return { startDate: iso(start), endDate: iso(end) }
}

// ---------- account discovery (for the picker) ----------
export async function listGa4Properties(brandId) {
  const j = await proxy(brandId, 'https://analyticsadmin.googleapis.com/v1beta/accountSummaries')
  const out = []
  for (const a of j.accountSummaries || []) {
    for (const p of a.propertySummaries || []) {
      out.push({ id: (p.property || '').replace('properties/', ''), label: p.displayName || p.property, account: a.displayName || '' })
    }
  }
  return out
}
export async function listGscSites(brandId) {
  const j = await proxy(brandId, 'https://searchconsole.googleapis.com/webmasters/v3/sites')
  return (j.siteEntry || [])
    .filter((s) => s.permissionLevel && s.permissionLevel !== 'siteUnverifiedUser')
    .map((s) => ({ site: s.siteUrl, level: s.permissionLevel }))
}

// ---------- Search Console ----------
function gscUrl(site) {
  return `https://searchconsole.googleapis.com/webmasters/v3/sites/${encodeURIComponent(site)}/searchAnalytics/query`
}
export async function gscTotals(brandId, site, startDate, endDate) {
  const j = await proxy(brandId, gscUrl(site), { startDate, endDate, dimensions: [], rowLimit: 1 })
  const r = (j.rows && j.rows[0]) || null
  return r
    ? { clicks: r.clicks ?? null, impressions: r.impressions ?? null, ctr: r.ctr ?? null, position: r.position ?? null }
    : { clicks: null, impressions: null, ctr: null, position: null }
}
export async function gscByDate(brandId, site, startDate, endDate) {
  const j = await proxy(brandId, gscUrl(site), { startDate, endDate, dimensions: ['date'], rowLimit: 1000 })
  return (j.rows || []).map((r) => ({ date: r.keys[0], clicks: r.clicks || 0, impressions: r.impressions || 0, ctr: r.ctr || 0, position: r.position || 0 }))
}
export async function gscTopQueries(brandId, site, startDate, endDate, rowLimit = 25) {
  const j = await proxy(brandId, gscUrl(site), { startDate, endDate, dimensions: ['query'], rowLimit })
  return (j.rows || []).map((r) => ({ query: r.keys[0], clicks: r.clicks || 0, impressions: r.impressions || 0, ctr: r.ctr || 0, position: r.position || 0 }))
}

// ---------- GA4 ----------
function ga4Url(property) {
  return `https://analyticsdata.googleapis.com/v1beta/properties/${property}:runReport`
}
const num = (v) => (v === undefined || v === null || v === '' ? null : Number(v))
export async function ga4Totals(brandId, property, startDate, endDate) {
  const j = await proxy(brandId, ga4Url(property), {
    dateRanges: [{ startDate, endDate }],
    metrics: [{ name: 'activeUsers' }, { name: 'sessions' }, { name: 'keyEvents' }, { name: 'engagementRate' }],
  })
  const mv = j.rows && j.rows[0] && j.rows[0].metricValues
  if (!mv) return { activeUsers: null, sessions: null, keyEvents: null, engagementRate: null }
  return { activeUsers: num(mv[0]?.value), sessions: num(mv[1]?.value), keyEvents: num(mv[2]?.value), engagementRate: num(mv[3]?.value) }
}
export async function ga4Channels(brandId, property, startDate, endDate) {
  const j = await proxy(brandId, ga4Url(property), {
    dateRanges: [{ startDate, endDate }],
    dimensions: [{ name: 'sessionDefaultChannelGroup' }],
    metrics: [{ name: 'sessions' }, { name: 'keyEvents' }],
    orderBys: [{ metric: { metricName: 'sessions' }, desc: true }],
    limit: 25,
  })
  return (j.rows || []).map((r) => ({ channel: r.dimensionValues[0].value, sessions: num(r.metricValues[0].value), keyEvents: num(r.metricValues[1].value) }))
}
export async function ga4LandingPages(brandId, property, startDate, endDate, limit = 25) {
  const j = await proxy(brandId, ga4Url(property), {
    dateRanges: [{ startDate, endDate }],
    dimensions: [{ name: 'landingPage' }],
    metrics: [{ name: 'sessions' }, { name: 'activeUsers' }],
    orderBys: [{ metric: { metricName: 'sessions' }, desc: true }],
    limit,
  })
  return (j.rows || []).map((r) => ({ page: r.dimensionValues[0].value, sessions: num(r.metricValues[0].value), activeUsers: num(r.metricValues[1].value) }))
}
