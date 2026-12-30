import { supabase } from './supabase'
import { isDemo, DEMO } from './demo'

async function authedPost(path, body) {
  const { data: { session } } = await supabase.auth.getSession()
  const token = session?.access_token
  if (!token) throw new Error('Session expired. Sign in again.')
  const r = await fetch('/api/' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify(body),
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j.error || `Request failed (${r.status})`)
  return j
}

export const runPageSpeed = (url, strategy) => isDemo() ? Promise.resolve(DEMO.pagespeed(strategy)) : authedPost('speed', { url, strategy })
export const runAudit = (url) => isDemo() ? Promise.resolve(DEMO.audit()) : authedPost('audit', { url })
export const runSitemap = (url) => isDemo() ? Promise.resolve(DEMO.sitemap()) : authedPost('sitemap', { url })
export const discoverSitemap = (url) => isDemo() ? Promise.resolve({ found: true, urls: DEMO.sitemap_urls(), count: DEMO.sitemap_urls().length }) : authedPost('sitemap', { url })
