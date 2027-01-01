import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useBrands } from '../lib/brand.jsx'
import { useConnection } from '../lib/hooks'
import { useDates } from '../lib/dates.jsx'
import SetupPicker from '../components/SetupPicker.jsx'
import { listSnapshots, deleteBrand } from '../lib/data'
import { defaultRange, ddmmmyy, gscTotals, ga4Totals, ga4Leads } from '../lib/google'
import { PageHead, Metric, Table, DateBar, int, pct } from '../components/ui.jsx'

const PAID = ['linkedin_ads', 'microsoft_ads', 'other_paid']
const label = (k) => k.replace(/_/g, ' ')

export default function Overview() {
  const { current, loading: brandsLoading } = useBrands()
  const { conn, loading: connLoading, reload } = useConnection(current, 'google')
  const navigate = useNavigate()
  const { range } = useDates()
  const [gsc, setGsc] = useState(null)
  const [ga4, setGa4] = useState(null)
  const [leads, setLeads] = useState(null)
  const [snaps, setSnaps] = useState([])
  const [busy, setBusy] = useState(false)

  const cfg = conn?.config || {}
  const connected = conn?.status === 'connected' && cfg.gsc_site && cfg.ga4_property

  useEffect(() => {
    if (!current) return
    listSnapshots(current.id).then(({ data }) => setSnaps(data || []))
  }, [current?.id])

  // Clear stale figures the moment the brand changes, so a new/unconnected
  // brand never shows the previous brand's numbers.
  useEffect(() => { setGsc(null); setGa4(null); setLeads(null); setBusy(false) }, [current?.id])

  useEffect(() => {
    if (!current || !connected) { setGsc(null); setGa4(null); setLeads(null); setBusy(false); return }
    let alive = true; setBusy(true)
    Promise.allSettled([
      gscTotals(current.id, cfg.gsc_site, range.startDate, range.endDate),
      ga4Totals(current.id, cfg.ga4_property, range.startDate, range.endDate),
      ga4Leads(current.id, cfg.ga4_property, range.startDate, range.endDate, cfg.lead_events || []),
    ]).then((r) => {
      if (!alive) return
      setGsc(r[0].status === 'fulfilled' ? r[0].value : null)
      setGa4(r[1].status === 'fulfilled' ? r[1].value : null)
      setLeads(r[2].status === 'fulfilled' ? r[2].value : null)
      setBusy(false)
    })
    return () => { alive = false }
  }, [current?.id, connected, cfg.gsc_site, cfg.ga4_property, JSON.stringify(cfg.lead_events), range])

  // latest snapshot per provider (never sum across mismatched periods)
  const latest = useMemo(() => {
    const m = {}
    for (const s of snaps) if (!m[s.provider]) m[s.provider] = s // snaps come newest-first
    return m
  }, [snaps])
  const crm = latest['pipeline_crm']
  const paidRows = PAID.map((p) => latest[p]).filter(Boolean)

  if (brandsLoading || connLoading) return <div className="muted">Loading…</div>
  if (!current) return (
    <div className="card empty"><h3>No brand yet</h3><p>Add a brand from the switcher above to begin. A new brand starts empty until you connect its accounts.</p></div>
  )
  if (conn && conn.status === 'connected' && (!conn.config?.gsc_site || !conn.config?.ga4_property))
    return <SetupPicker brand={current} onSaved={reload} />

  const g = gsc || {}; const a = ga4 || {}

  async function removeBrand() {
    if (!window.confirm(`Delete brand "${current.name}"? This removes its connections and data. This cannot be undone.`)) return
    const { error } = await deleteBrand(current.id)
    if (error) alert('Could not delete the brand.'); else location.reload()
  }

  return (
    <div>
      <div className="pagehead-row">
        <PageHead title={current.name} sub={`${current.website || 'No website set'} · ${ddmmmyy(range.startDate)} – ${ddmmmyy(range.endDate)}`} />
        <button className="mini danger" onClick={removeBrand}>Delete brand</button>
      </div>
      <DateBar />

      {!connected && (
        <div className="card hint" style={{ marginTop: 14 }}>
          Connect Google for {current.name} to fill the live numbers. <a className="link" href="/connections">Connections →</a>
        </div>
      )}

      <h3 className="sech">Organic search</h3>
      <div className="metric-row">
        <Metric src="Search Console" n={int(g.clicks)} l="Search clicks" onClick={() => navigate('/analytics')} />
        <Metric src="Search Console" n={int(g.impressions)} l="Impressions" onClick={() => navigate('/analytics')} />
        <Metric src="GA4" n={int(a.activeUsers)} l="Active users" onClick={() => navigate('/analytics')} />
        <Metric src="GA4" n={int(a.sessions)} l="Sessions" onClick={() => navigate('/analytics')} />
      </div>

      <h3 className="sech">Conversions</h3>
      <div className="metric-row">
        {leads !== null
          ? <Metric src="GA4" n={int(leads)} l="Website leads" onClick={() => navigate('/leads')} />
          : <Metric src="GA4" n={int(a.keyEvents)} l="Key events" onClick={() => navigate('/leads')} />}
        <Metric src="GA4" n={pct(a.engagementRate)} l="Engagement rate" onClick={() => navigate('/analytics')} />
        <Metric src="Imported" n={crm ? int(crm.metrics.qualified_leads ?? crm.metrics.inbound_leads) : '--'} l="CRM leads" onClick={() => navigate('/integrations')} />
        <Metric src="Imported" n={paidRows.length ? int(paidRows.reduce((s, r) => s + (Number(r.metrics.spend) || 0), 0)) : '--'} l="Paid spend" onClick={() => navigate('/integrations')} />
      </div>

      {(crm || paidRows.length > 0) && (
        <div className="card" style={{ marginTop: 18 }}>
          <div className="drawer-head"><h3>Imported reports (latest per source)</h3></div>
          <Table
            head={['Source', 'Period', 'Key figures']}
            rows={[...paidRows, crm].filter(Boolean).map((s) => [
              label(s.provider), `${s.start_date} → ${s.end_date}`,
              Object.entries(s.metrics || {}).slice(0, 4).map(([k, v]) => `${label(k)} ${int(v)}`).join(', '),
            ])}
          />
          <p className="muted">Imported figures cover their own exact period and aren't merged across periods or currencies.</p>
        </div>
      )}

      {busy && <div className="muted">Loading live numbers…</div>}
    </div>
  )
}
