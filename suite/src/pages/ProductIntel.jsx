import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useBrands } from '../lib/brand.jsx'
import { useConnection } from '../lib/hooks'
import { useDates } from '../lib/dates.jsx'
import SetupPicker from '../components/SetupPicker.jsx'
import { saveConnectionConfig } from '../lib/data'
import { ddmmmyy, ga4LandingPages, gscPages } from '../lib/google'
import { PageHead, Table, DateBar, ConnectFirst, int, pos } from '../components/ui.jsx'

export default function ProductIntel() {
  const { current } = useBrands()
  const navigate = useNavigate()
  const { conn, loading, reload } = useConnection(current, 'google')
  const { range } = useDates()
  const [ga4, setGa4] = useState([])
  const [gsc, setGsc] = useState([])
  const [draft, setDraft] = useState('')
  const [saving, setSaving] = useState(false)
  const cfg = conn?.config || {}
  const patterns = cfg.product_patterns || []

  useEffect(() => { setDraft(patterns.join('\n')) }, [JSON.stringify(patterns)])
  useEffect(() => {
    if (!cfg.ga4_property && !cfg.gsc_site) return
    if (cfg.ga4_property) ga4LandingPages(current.id, cfg.ga4_property, range.startDate, range.endDate).then(setGa4).catch(() => setGa4([]))
    if (cfg.gsc_site) gscPages(current.id, cfg.gsc_site, range.startDate, range.endDate).then(setGsc).catch(() => setGsc([]))
  }, [cfg.ga4_property, cfg.gsc_site, current?.id, range])

  const grouped = useMemo(() => {
    if (!patterns.length) return []
    const path = (u) => { try { return new URL(u, 'https://x').pathname } catch { return u || '' } }
    return patterns.map((p) => {
      const g = ga4.filter((r) => path(r.page || r.landingPage || '').includes(p))
      const s = gsc.filter((r) => path(r.page || r.key || '').includes(p))
      return {
        p,
        sessions: g.reduce((a, r) => a + (+r.sessions || 0), 0),
        users: g.reduce((a, r) => a + (+r.users || +r.totalUsers || 0), 0),
        clicks: s.reduce((a, r) => a + (+r.clicks || 0), 0),
        impressions: s.reduce((a, r) => a + (+r.impressions || 0), 0),
        urls: new Set([...g.map((r) => path(r.page || r.landingPage)), ...s.map((r) => path(r.page || r.key))]).size,
      }
    })
  }, [JSON.stringify(patterns), ga4, gsc])

  if (!current) return <div className="card empty"><h3>No brand selected</h3><p>Pick or add a brand first.</p></div>
  if (loading) return <div className="muted">Loading…</div>
  if (!conn || conn.status !== 'connected') return <ConnectFirst brand={current} what="product intelligence" />
  if (!cfg.ga4_property && !cfg.gsc_site) return <SetupPicker brand={current} onSaved={reload} />

  const save = async () => {
    setSaving(true)
    const list = draft.split('\n').map((s) => s.trim()).filter(Boolean)
    await saveConnectionConfig(current.id, 'google', { ...cfg, product_patterns: list })
    setSaving(false); reload()
  }

  return (
    <div>
      <PageHead title="Product intelligence" sub={`${current.name} · ${ddmmmyy(range.startDate)} – ${ddmmmyy(range.endDate)}`} />
      <DateBar />

      <div className="card">
        <div className="drawer-head"><h3>Product URL patterns</h3><button className="mini primary" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save patterns'}</button></div>
        <p className="muted">One URL fragment per line (e.g. <code>/grocery</code>, <code>/product/</code>, <code>/pharmacy</code>). Pages whose path contains a fragment are grouped under it.</p>
        <textarea className="input" rows={4} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={'/grocery\n/pharmacy\n/restaurant'} style={{ fontFamily: 'ui-monospace, monospace', width: '100%' }} />
      </div>

      {grouped.length === 0 ? (
        <div className="card hint" style={{ marginTop: 16 }}>Add at least one URL pattern above to see performance grouped by product line.</div>
      ) : (
        <div className="card" style={{ marginTop: 16 }}>
          <div className="drawer-head"><h3>By product line</h3></div>
          <Table head={['Product line', 'URLs', 'Sessions', 'Users', 'Clicks', 'Impressions']}
            rows={grouped.map((r) => [r.p, int(r.urls), int(r.sessions), int(r.users), int(r.clicks), int(r.impressions)])} />
        </div>
      )}
      <p className="muted">Grouping is by URL path only — a page counts toward every pattern its path contains. Sessions (GA4) and clicks (Search) measure different things.</p>
    </div>
  )
}
