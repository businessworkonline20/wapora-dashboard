import { useState } from 'react'
import { useBrands } from '../lib/brand.jsx'
import { useConnection } from '../lib/hooks'
import { useDates } from '../lib/dates.jsx'
import SetupPicker from '../components/SetupPicker.jsx'
import { ddmmmyy, gscTotals, ga4Totals, gscTopQueries, gscPages, ga4Channels } from '../lib/google'
import { PageHead, Table, DateBar, ConnectFirst, int, pct, pos } from '../components/ui.jsx'

const SECTIONS = [
  { k: 'kpis', label: 'Headline KPIs' },
  { k: 'queries', label: 'Top search queries' },
  { k: 'pages', label: 'Top pages' },
  { k: 'channels', label: 'Traffic channels' },
]

function toCsv(report) {
  const lines = []
  if (report.kpis) { lines.push('Headline KPIs'); lines.push('Metric,Value'); Object.entries(report.kpis).forEach(([k, v]) => lines.push(`${k},${v}`)); lines.push('') }
  if (report.queries) { lines.push('Top queries'); lines.push('Query,Clicks,Impressions,CTR,Position'); report.queries.forEach((r) => lines.push([r.query, r.clicks, r.impressions, r.ctr, r.position].join(','))); lines.push('') }
  if (report.pages) { lines.push('Top pages'); lines.push('Page,Clicks,Impressions,Position'); report.pages.forEach((r) => lines.push([r.page, r.clicks, r.impressions, r.position].join(','))); lines.push('') }
  if (report.channels) { lines.push('Channels'); lines.push('Channel,Sessions,Key events'); report.channels.forEach((r) => lines.push([r.channel, r.sessions, r.keyEvents].join(','))); lines.push('') }
  return lines.join('\n')
}

export default function Report() {
  const { current } = useBrands()
  const { conn, loading, reload } = useConnection(current, 'google')
  const { range } = useDates()
  const [sel, setSel] = useState({ kpis: true, queries: true, pages: true, channels: true })
  const [report, setReport] = useState(null)
  const [busy, setBusy] = useState(false)
  const cfg = conn?.config || {}

  if (!current) return <div className="card empty"><h3>No brand selected</h3><p>Pick or add a brand first.</p></div>
  if (loading) return <div className="muted">Loading…</div>
  if (!conn || conn.status !== 'connected') return <ConnectFirst brand={current} what="reports" />
  if (!cfg.gsc_site || !cfg.ga4_property) return <SetupPicker brand={current} onSaved={reload} />

  const generate = async () => {
    setBusy(true)
    const out = { brand: current.name, period: `${ddmmmyy(range.startDate)} – ${ddmmmyy(range.endDate)}` }
    const [gt, at] = await Promise.all([gscTotals(current.id, cfg.gsc_site, range.startDate, range.endDate), ga4Totals(current.id, cfg.ga4_property, range.startDate, range.endDate)])
    if (sel.kpis) out.kpis = { Clicks: int(gt.clicks), Impressions: int(gt.impressions), 'Avg position': pos(gt.position), Sessions: int(at.sessions), 'Active users': int(at.activeUsers), 'Key events': int(at.keyEvents) }
    if (sel.queries) out.queries = (await gscTopQueries(current.id, cfg.gsc_site, range.startDate, range.endDate, 10)) || []
    if (sel.pages) out.pages = (await gscPages(current.id, cfg.gsc_site, range.startDate, range.endDate, 10)) || []
    if (sel.channels) out.channels = (await ga4Channels(current.id, cfg.ga4_property, range.startDate, range.endDate)) || []
    setReport(out); setBusy(false)
  }

  const exportCsv = () => {
    const blob = new Blob([toCsv(report)], { type: 'text/csv' })
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob)
    a.download = `${current.name}-report-${range.startDate}_${range.endDate}.csv`; a.click()
  }

  return (
    <div>
      <PageHead title="Report builder" sub={`${current.name} · assemble and export a snapshot`} />
      <DateBar />

      <div className="card no-print">
        <div className="drawer-head"><h3>Sections</h3>
          <div className="kv-row">
            <button className="mini" onClick={generate} disabled={busy}>{busy ? 'Building…' : 'Generate'}</button>
            {report && <button className="mini" onClick={exportCsv}>Export CSV</button>}
            {report && <button className="mini primary" onClick={() => window.print()}>Print / PDF</button>}
          </div>
        </div>
        <div className="kv-row" style={{ flexWrap: 'wrap', gap: 14 }}>
          {SECTIONS.map((s) => (
            <label key={s.k} className="kv-row" style={{ gap: 6 }}>
              <input type="checkbox" checked={!!sel[s.k]} onChange={(e) => setSel({ ...sel, [s.k]: e.target.checked })} />{s.label}
            </label>
          ))}
        </div>
      </div>

      {report && (
        <div className="report-sheet" style={{ marginTop: 16 }}>
          <div className="report-head"><h2>{report.brand}</h2><span className="muted">{report.period}</span></div>
          {report.kpis && (<div className="card"><h3>Headline KPIs</h3><Table head={['Metric', 'Value']} rows={Object.entries(report.kpis)} /></div>)}
          {report.queries && (<div className="card"><h3>Top search queries</h3><Table head={['Query', 'Clicks', 'Impr.', 'CTR', 'Pos.']} rows={report.queries.map((r) => [r.query, int(r.clicks), int(r.impressions), pct(r.ctr), pos(r.position)])} /></div>)}
          {report.pages && (<div className="card"><h3>Top pages</h3><Table head={['Page', 'Clicks', 'Impr.', 'Pos.']} rows={report.pages.map((r) => [r.page, int(r.clicks), int(r.impressions), pos(r.position)])} /></div>)}
          {report.channels && (<div className="card"><h3>Traffic channels</h3><Table head={['Channel', 'Sessions', 'Key events']} rows={report.channels.map((r) => [r.channel, int(r.sessions), int(r.keyEvents)])} /></div>)}
        </div>
      )}
    </div>
  )
}
