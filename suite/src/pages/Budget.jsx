import { useEffect, useMemo, useState } from 'react'
import { useBrands } from '../lib/brand.jsx'
import { useConnection } from '../lib/hooks'
import { useDates } from '../lib/dates.jsx'
import { saveConnectionConfig, listSnapshots } from '../lib/data'
import { ddmmmyy, ga4Totals, ga4Leads } from '../lib/google'
import { PageHead, Table, DateBar, int } from '../components/ui.jsx'

const money = (n) => (n == null || isNaN(n) ? '--' : Math.round(n).toLocaleString())

export default function Budget() {
  const { current } = useBrands()
  const { conn, reload } = useConnection(current, 'google')
  const { range } = useDates()
  const [snaps, setSnaps] = useState([])
  const [ga4, setGa4] = useState({})
  const [leads, setLeads] = useState(null)
  const [t, setT] = useState({ spend: '', leads: '', revenue: '' })
  const [saving, setSaving] = useState(false)
  const cfg = conn?.config || {}
  const targets = cfg.targets || {}

  useEffect(() => { setT({ spend: targets.spend ?? '', leads: targets.leads ?? '', revenue: targets.revenue ?? '' }) }, [JSON.stringify(targets)])
  useEffect(() => {
    if (!current) return
    listSnapshots(current.id).then(({ data }) => setSnaps(data || []))
    if (cfg.ga4_property) {
      ga4Totals(current.id, cfg.ga4_property, range.startDate, range.endDate).then(setGa4).catch(() => setGa4({}))
      ga4Leads(current.id, cfg.ga4_property, range.startDate, range.endDate, cfg.lead_events || []).then(setLeads).catch(() => setLeads(null))
    }
  }, [current?.id, cfg.ga4_property, range])

  const actual = useMemo(() => {
    const overlaps = (s) => s.start_date <= range.endDate && s.end_date >= range.startDate
    const spend = snaps.filter(overlaps).reduce((a, s) => a + (+(s.metrics?.spend ?? s.metrics?.cost) || 0), 0)
    const revenue = snaps.filter(overlaps).reduce((a, s) => a + (+(s.metrics?.revenue) || 0), 0)
    const leadsN = leads != null ? leads : (ga4.keyEvents || 0)
    return { spend, revenue, leads: leadsN }
  }, [snaps, leads, ga4, range])

  if (!current) return <div className="card empty"><h3>No brand selected</h3><p>Pick or add a brand first.</p></div>

  const save = async () => {
    setSaving(true)
    const next = { spend: +t.spend || 0, leads: +t.leads || 0, revenue: +t.revenue || 0 }
    await saveConnectionConfig(current.id, 'google', { ...cfg, targets: next })
    setSaving(false); reload()
  }

  const pace = (a, tgt) => (!tgt ? '--' : `${Math.round((a / tgt) * 100)}%`)
  const rows = [
    ['Ad spend', money(targets.spend), money(actual.spend), pace(actual.spend, targets.spend)],
    ['Leads', int(targets.leads), int(actual.leads), pace(actual.leads, targets.leads)],
    ['Revenue', money(targets.revenue), money(actual.revenue), pace(actual.revenue, targets.revenue)],
  ]
  const cpl = actual.leads ? actual.spend / actual.leads : null
  const roas = actual.spend ? actual.revenue / actual.spend : null

  return (
    <div>
      <PageHead title="Budget & targets" sub={`${current.name} · ${ddmmmyy(range.startDate)} – ${ddmmmyy(range.endDate)}`} />
      <DateBar />

      <div className="card">
        <div className="drawer-head"><h3>Period targets</h3><button className="mini primary" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save targets'}</button></div>
        <div className="form-row3">
          <label>Ad spend<input className="input" type="number" value={t.spend} onChange={(e) => setT({ ...t, spend: e.target.value })} /></label>
          <label>Leads<input className="input" type="number" value={t.leads} onChange={(e) => setT({ ...t, leads: e.target.value })} /></label>
          <label>Revenue<input className="input" type="number" value={t.revenue} onChange={(e) => setT({ ...t, revenue: e.target.value })} /></label>
        </div>
        <p className="muted">Targets are for the loaded period. Actual spend and revenue come from imported paid/CRM reports; leads come from GA4.</p>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="drawer-head"><h3>Target vs actual</h3></div>
        <Table head={['Metric', 'Target', 'Actual', 'Pace']} rows={rows} />
        <div className="kv-row" style={{ marginTop: 10 }}>
          <span className="pill">Cost per lead: {cpl == null ? '--' : money(cpl)}</span>
          <span className="pill">ROAS: {roas == null ? '--' : roas.toFixed(2) + '×'}</span>
        </div>
      </div>
      <p className="muted">Pace over 100% means you're ahead of target for the period; it isn't annualised.</p>
    </div>
  )
}
