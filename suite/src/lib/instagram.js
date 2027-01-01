// Per-brand Instagram (organic) data layer. Calls go through /api/instagram/*,
// which attaches the brand's own Instagram token server-side. The browser never
// sees the token.
import { supabase } from './supabase'
import { isDemo, DEMO } from './demo'

async function call(route, body) {
  const { data: { session } } = await supabase.auth.getSession()
  const token = session?.access_token
  if (!token) throw new Error('Session expired. Sign in again.')
  const r = await fetch('/api/' + route, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify(body),
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j.error || `Request failed (${r.status})`)
  return j
}

// Returns { profile: {...}, insights: {...} } for the brand's IG business account.
export async function instagramReport(brandId, igId) {
  if (isDemo()) return DEMO.instagramReport()
  return call('instagram/report', { brand_id: brandId, ig_id: igId || undefined })
}

// Pull a single metric value out of the Graph insights payload (metric_type=total_value).
export function insightValue(insights, name) {
  const d = (insights?.data || []).find((x) => x.name === name)
  return d?.total_value?.value ?? null
}
