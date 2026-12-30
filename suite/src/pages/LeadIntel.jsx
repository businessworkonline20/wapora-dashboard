import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useBrands } from '../lib/brand.jsx'
import { useConnection } from '../lib/hooks'
import { useDates } from '../lib/dates.jsx'
import SetupPicker from '../components/SetupPicker.jsx'
import { listSnapshots } from '../lib/data'
import { ddmmmyy, ga4Totals, ga4Leads } from '../lib/google'
import { PageHead, Metric, Table, DateBar, ConnectFirst, int } from '../components/ui.jsx'

export default function LeadIntel() {
  const { current } = useBrands()
  const navigate = useNavigate()
  const { conn, loading, reload } = useConnection(current, 'google')
  const { range } = useDates()
  const [ga4, setGa4] = useState({})
  const [leads, setLeads] = useState(null)
  const [crm, setCrm] = useState(null)
  const cfg = conn?.config || {}

  useEffect(() => {
    if (!cfg.ga4_property) return
    ga4Totals(current.id, cfg.ga4_property, range.startDate, range.endDate).then(setGa4).catch(() => setGa4({}))
    ga4Leads(current.id, cfg.ga4_property, range.startDate, range.endDate, cfg.lead_events || []).then(setLeads).catch(() => setLeads(null))
    listSnapshots(current.id).then(({ data }) => setCrm((data || []).find((s) => s.provider === 'pipeline_crm') || null))
  }, [cfg.ga4_property, JSON.stringify(cfg.lead_events), current?.id, range])

  if (!current) return <div className="card empty"><h3>No brand selected</h3><p>Pick or add a brand first.</p></div>
  if (loading) return <div className="muted">Loading…</div>
  if (!conn || conn.status !== 'connected') return <ConnectFirst brand={current} what="lead intelligence" />
  if (!cfg.ga4_property) return <SetupPicker brand={current} onSaved={reload} />

  const m = crm?.metrics || {}
  const hasCrm = !!crm

  return (
    <div>
      <PageHead title="Lead intelligence" sub={`${current.name} · ${ddmmmyy(range.startDate)} – ${ddmmmyy(range.endDate)}`} />
      <DateBar />

      <h3 className="sech">Website (GA4 events)</h3>
      <div className="metric-row">
        <Metric src="GA4" n={leads == null ? int(ga4.keyEvents) : int(leads)} l={leads == null ? 'Key events' : 'Website lead events'} onClick={() => navigate('/leads')} />
        <Metric src="GA4" n={int(ga4.sessions)} l="Sessions" onClick={() => navigate('/analytics')} />
      </div>

      <h3 className="sech">CRM (imported)</h3>
      {hasCrm ? (
        <div className="metric-row">
          <Metric src="CRM" n={int(m.inbound_leads)} l="Inbound leads" />
          <Metric src="CRM" n={int(m.qualified_leads)} l="Qualified leads" />
          <Metric src="CRM" n={int(m.meetings_scheduled ?? m.demos_completed)} l="Meetings / demos" />
          <Metric src="CRM" n={int(m.won_deals)} l="Won deals" />
        </div>
      ) : (
        <div className="card hint">No CRM report imported for this brand. Add one on <a className="link" onClick={() => navigate('/integrations')}>Imports → Pipeline CRM</a> to see the full funnel.</div>
      )}

      {hasCrm && (
        <div className="card" style={{ marginTop: 18 }}>
          <div className="drawer-head"><h3>CRM funnel</h3><span className="muted">{crm.start_date} → {crm.end_date}</span></div>
          <Table head={['Stage', 'Count']} rows={[
            ['Inbound leads', int(m.inbound_leads)], ['Qualified leads', int(m.qualified_leads)],
            ['Meetings scheduled', int(m.meetings_scheduled)], ['Demos completed', int(m.demos_completed)],
            ['Won deals', int(m.won_deals)], ['Lost deals', int(m.lost_deals)],
            ['Revenue' + (crm.currency ? ` (${crm.currency})` : ''), int(m.revenue)],
          ].filter((r) => r[1] !== '--')} />
        </div>
      )}
      <p className="muted">GA4 lead events and CRM qualified leads are different measurements and aren't added together. A GA4 event is a form action, not a unique qualified person.</p>
    </div>
  )
}
