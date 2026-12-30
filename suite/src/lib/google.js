// Per-brand Google data layer. Every call goes through /api/google, which attaches
// the brand's own OAuth token server-side. The browser never sees a token.
// Rules from the spec: show a dash for unavailable, never a fabricated zero;
// dates display DD-MMM-YY but the API uses YYYY-MM-DD; default range ends 3 days
// back (Google reporting latency).
import { supabase } from './supabase'
import { isDemo, DEMO } from './demo'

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
// The period of equal length immediately before the given range (for comparisons).
export function precedingRange(range) {
  const s = new Date(range.startDate + 'T00:00:00'), e = new Date(range.endDate + 'T00:00:00')
  const len = Math.round((e - s) / 86400000) + 1
  const prevEnd = new Date(s); prevEnd.setDate(prevEnd.getDate() - 1)
  const prevStart = new Date(prevEnd); prevStart.setDate(prevStart.getDate() - (len - 1))
  return { startDate: iso(prevStart), endDate: iso(prevEnd) }
}
export const pctChange = (now, prev) => (prev == null || now == null || prev === 0 ? null : ((now - prev) / prev) * 100)

// ---------- account discovery (for the picker) ----------
export async function listGa4Properties(brandId) {
  if (isDemo()) return DEMO.ga4Properties()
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
  if (isDemo()) return DEMO.gscSites()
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
  if (isDemo()) return DEMO.gscTotals()
  const j = await proxy(brandId, gscUrl(site), { startDate, endDate, dimensions: [], rowLimit: 1 })
  const r = (j.rows && j.rows[0]) || null
  return r
    ? { clicks: r.clicks ?? null, impressions: r.impressions ?? null, ctr: r.ctr ?? null, position: r.position ?? null }
    : { clicks: null, impressions: null, ctr: null, position: null }
}
export async function gscByDate(brandId, site, startDate, endDate) {
  if (isDemo()) return DEMO.gscByDate()
  const j = await proxy(brandId, gscUrl(site), { startDate, endDate, dimensions: ['date'], rowLimit: 1000 })
  return (j.rows || []).map((r) => ({ date: r.keys[0], clicks: r.clicks || 0, impressions: r.impressions || 0, ctr: r.ctr || 0, position: r.position || 0 }))
}
export async function gscTopQueries(brandId, site, startDate, endDate, rowLimit = 25) {
  if (isDemo()) return DEMO.gscTopQueries()
  const j = await proxy(brandId, gscUrl(site), { startDate, endDate, dimensions: ['query'], rowLimit })
  return (j.rows || []).map((r) => ({ query: r.keys[0], clicks: r.clicks || 0, impressions: r.impressions || 0, ctr: r.ctr || 0, position: r.position || 0 }))
}

// Known pages from Search Console (for the page inventory)
export async function gscPages(brandId, site, startDate, endDate, rowLimit = 200) {
  if (isDemo()) return DEMO.gscPages()
  const j = await proxy(brandId, gscUrl(site), { startDate, endDate, dimensions: ['page'], rowLimit })
  return (j.rows || []).map((r) => ({ page: r.keys[0], clicks: r.clicks || 0, impressions: r.impressions || 0, ctr: r.ctr || 0, position: r.position || 0 }))
}

// URL Inspection API — Google's indexed-state snapshot for one URL (not a live test).
export async function urlInspect(brandId, site, inspectionUrl) {
  if (isDemo()) return DEMO.urlInspect()
  const j = await proxy(brandId, 'https://searchconsole.googleapis.com/v1/urlInspection/index:inspect',
    { inspectionUrl, siteUrl: site })
  const r = (j.inspectionResult && j.inspectionResult.indexStatusResult) || {}
  return {
    verdict: r.verdict || null, coverage: r.coverageState || null,
    robots: r.robotsTxtState || null, indexing: r.indexingState || null,
    lastCrawl: r.lastCrawlTime || null, googleCanonical: r.googleCanonical || null, userCanonical: r.userCanonical || null,
  }
}

// query + page pairs, with optional keyword/page filters and exact-URL match (Rankings explorer)
export async function gscQueryPage(brandId, site, startDate, endDate, opts = {}, rowLimit = 1000) {
  if (isDemo()) return DEMO.gscQueryPage()
  const { query, page, exact } = opts
  const filters = []
  if (query) filters.push({ dimension: 'query', operator: 'contains', expression: query })
  if (page) filters.push({ dimension: 'page', operator: exact ? 'equals' : 'contains', expression: page })
  const body = { startDate, endDate, dimensions: ['query', 'page'], rowLimit }
  if (filters.length) body.dimensionFilterGroups = [{ filters }]
  const j = await proxy(brandId, gscUrl(site), body)
  return (j.rows || []).map((r) => ({ query: r.keys[0], page: r.keys[1], clicks: r.clicks || 0, impressions: r.impressions || 0, ctr: r.ctr || 0, position: r.position || 0 }))
}

// ---------- GA4 ----------
function ga4Url(property) {
  return `https://analyticsdata.googleapis.com/v1beta/properties/${property}:runReport`
}
const num = (v) => (v === undefined || v === null || v === '' ? null : Number(v))
export async function ga4Totals(brandId, property, startDate, endDate) {
  if (isDemo()) return DEMO.ga4Totals()
  const j = await proxy(brandId, ga4Url(property), {
    dateRanges: [{ startDate, endDate }],
    metrics: [{ name: 'activeUsers' }, { name: 'sessions' }, { name: 'keyEvents' }, { name: 'engagementRate' }],
  })
  const mv = j.rows && j.rows[0] && j.rows[0].metricValues
  if (!mv) return { activeUsers: null, sessions: null, keyEvents: null, engagementRate: null }
  return { activeUsers: num(mv[0]?.value), sessions: num(mv[1]?.value), keyEvents: num(mv[2]?.value), engagementRate: num(mv[3]?.value) }
}
export async function ga4Channels(brandId, property, startDate, endDate) {
  if (isDemo()) return DEMO.ga4Channels()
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
  if (isDemo()) return DEMO.ga4LandingPages()
  const j = await proxy(brandId, ga4Url(property), {
    dateRanges: [{ startDate, endDate }],
    dimensions: [{ name: 'landingPage' }],
    metrics: [{ name: 'sessions' }, { name: 'activeUsers' }],
    orderBys: [{ metric: { metricName: 'sessions' }, desc: true }],
    limit,
  })
  return (j.rows || []).map((r) => ({ page: r.dimensionValues[0].value, sessions: num(r.metricValues[0].value), activeUsers: num(r.metricValues[1].value) }))
}

// Discover GA4 event names + counts for the range (for lead mapping).
export async function ga4EventNames(brandId, property, startDate, endDate, limit = 100) {
  if (isDemo()) return DEMO.ga4EventNames()
  const j = await proxy(brandId, ga4Url(property), {
    dateRanges: [{ startDate, endDate }],
    dimensions: [{ name: 'eventName' }],
    metrics: [{ name: 'eventCount' }],
    orderBys: [{ metric: { metricName: 'eventCount' }, desc: true }],
    limit,
  })
  return (j.rows || []).map((r) => ({ event: r.dimensionValues[0].value, count: num(r.metricValues[0].value) }))
}

// Count the mapped lead events (sum of eventCount for the chosen event names).
export async function ga4Leads(brandId, property, startDate, endDate, eventNames) {
  if (isDemo()) return DEMO.ga4Leads()
  if (!eventNames || eventNames.length === 0) return null
  const j = await proxy(brandId, ga4Url(property), {
    dateRanges: [{ startDate, endDate }],
    dimensions: [{ name: 'eventName' }],
    metrics: [{ name: 'eventCount' }],
    dimensionFilter: { filter: { fieldName: 'eventName', inListFilter: { values: eventNames } } },
  })
  if (!j.rows || j.rows.length === 0) return 0
  return j.rows.reduce((s, r) => s + (num(r.metricValues[0].value) || 0), 0)
}

// Site-level engagement totals (distinct active users are NOT summable from per-page rows).
export async function ga4EngagementTotals(brandId, property, startDate, endDate, channel) {
  if (isDemo()) return DEMO.ga4EngagementTotals()
  const body = {
    dateRanges: [{ startDate, endDate }],
    metrics: [{ name: 'screenPageViews' }, { name: 'activeUsers' }, { name: 'userEngagementDuration' }],
  }
  if (channel && channel !== 'All channels')
    body.dimensionFilter = { filter: { fieldName: 'sessionDefaultChannelGroup', stringFilter: { value: channel } } }
  const j = await proxy(brandId, ga4Url(property), body)
  const mv = j.rows && j.rows[0] && j.rows[0].metricValues
  if (!mv) return { views: null, users: null, duration: null, perUser: null, perView: null }
  const views = num(mv[0]?.value), users = num(mv[1]?.value), dur = num(mv[2]?.value)
  return { views, users, duration: dur, perUser: users ? dur / users : null, perView: views ? dur / views : null }
}

// Channel + campaign + source/medium attribution (Marketing overview).
export async function ga4Campaigns(brandId, property, startDate, endDate, limit = 50) {
  if (isDemo()) return DEMO.ga4Campaigns()
  const j = await proxy(brandId, ga4Url(property), {
    dateRanges: [{ startDate, endDate }],
    dimensions: [{ name: 'sessionDefaultChannelGroup' }, { name: 'sessionCampaignName' }, { name: 'sessionSourceMedium' }],
    metrics: [{ name: 'sessions' }, { name: 'keyEvents' }],
    orderBys: [{ metric: { metricName: 'sessions' }, desc: true }],
    limit,
  })
  return (j.rows || []).map((r) => ({
    channel: r.dimensionValues[0].value, campaign: r.dimensionValues[1].value, sourceMedium: r.dimensionValues[2].value,
    sessions: num(r.metricValues[0].value), keyEvents: num(r.metricValues[1].value),
  }))
}

// Page engagement: active-time per page. Per-user = seconds / activeUsers; per-view = seconds / views.
export async function ga4Engagement(brandId, property, startDate, endDate, channel, limit = 50) {
  if (isDemo()) return DEMO.ga4Engagement()
  const body = {
    dateRanges: [{ startDate, endDate }],
    dimensions: [{ name: 'pagePath' }],
    metrics: [{ name: 'screenPageViews' }, { name: 'activeUsers' }, { name: 'userEngagementDuration' }],
    orderBys: [{ metric: { metricName: 'screenPageViews' }, desc: true }],
    limit,
  }
  if (channel && channel !== 'All channels')
    body.dimensionFilter = { filter: { fieldName: 'sessionDefaultChannelGroup', stringFilter: { value: channel } } }
  const j = await proxy(brandId, ga4Url(property), body)
  const rows = (j.rows || []).map((r) => {
    const views = num(r.metricValues[0].value), users = num(r.metricValues[1].value), dur = num(r.metricValues[2].value)
    return {
      page: r.dimensionValues[0].value, views, users, duration: dur,
      perUser: users ? dur / users : null, perView: views ? dur / views : null,
    }
  })
  return rows
}
