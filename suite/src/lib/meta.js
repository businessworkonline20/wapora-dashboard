// Per-brand Meta Ads data layer. All calls go through /api/meta/*, which attaches
// the brand's own Meta token server-side. The browser never sees the token.
import { supabase } from './supabase'
import { isDemo } from './demo'
import { DEMO } from './demo'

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

export async function metaAccounts(brandId) {
  if (isDemo()) return DEMO.metaAccounts()
  const j = await call('meta/accounts', { brand_id: brandId })
  return j.accounts || []
}

// level: 'campaign' (default) for the table, 'account' for a single totals row (real reach)
export async function metaInsights(brandId, accountId, since, until, level = 'campaign') {
  if (isDemo()) return DEMO.metaInsights(level)
  const j = await call('meta/insights', { brand_id: brandId, account_id: accountId, since, until, level })
  return j.rows || []
}
