// Per-brand Google Ads data layer. Reuses the brand's Google OAuth (now granted
// the adwords scope) plus a server-side developer token. Browser never sees tokens.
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
  if (j.error) throw new Error(j.error)
  return j
}

export async function googleAdsCustomers(brandId) {
  if (isDemo()) return DEMO.googleAdsCustomers()
  const j = await call('googleads/customers', { brand_id: brandId })
  return j.accounts || []
}

export async function googleAdsInsights(brandId, customerId, since, until) {
  if (isDemo()) return DEMO.googleAdsInsights()
  const j = await call('googleads/insights', { brand_id: brandId, customer_id: customerId, since, until })
  return j.rows || []
}
