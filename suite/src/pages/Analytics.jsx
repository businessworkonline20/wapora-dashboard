import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useBrands } from '../lib/brand.jsx'
import { useDates } from '../lib/dates.jsx'
import { DateBar } from '../components/ui.jsx'
import SetupPicker from '../components/SetupPicker.jsx'
import { getConnection, saveConnectionConfig } from '../lib/data'
import {
  defaultRange, ddmmmyy, iso,
  listGa4Properties, listGscSites,
  gscTotals, gscByDate, gscTopQueries,
  ga4Totals, ga4Channels, ga4LandingPages,
} from '../lib/google'

const PRESETS = [{ d: 7, l: 'Last 7 days' }, { d: 28, l: 'Last 28 days' }, { d: 90, l: 'Last 90 days' }]

// number helpers — dash for unavailable, keep a real measured zero
const dash = (v) => (v === null || v === undefined || Number.isNaN(v) ? '--' : v)
const int = (v) => (v === null || v === undefined ? '--' : Math.round(v).toLocaleString())
const pct = (v) => (v === null || v === undefined ? '--' : (v * 100).toFixed(2) + '%')
const pos = (v) => (v === null || v === undefined ? '--' : v.toFixed(1))

export default function Analytics() {
  const { current } = useBrands()
  const [conn, setConn] = useState(undefined) // undefined=loading, null=none

  useEffect(() => {
    if (!current) return
    setConn(undefined)
    getConnection(current.id, 'google').then(({ data }) => setConn(data))
  }, [current])

  if (!current) return <div className="card empty"><h3>No brand selected</h3><p>Pick or add a brand first.</p></div>
  if (conn === undefined) return <div className="muted">Loading…</div>
  if (!conn || conn.status !== 'connected')
    return (
      <div className="card empty">
        <h3>Connect Google first</h3>
        <p>{current.name} needs Google connected before analytics can load.</p>
        <Link className="primary" to="/connections" style={{ marginTop: 14, display: 'inline-block' }}>Go to Connections</Link>
      </div>
    )

  const cfg = conn.config || {}
  if (!cfg.ga4_property || !cfg.gsc_site)
    return <SetupPicker brand={current} onSaved={(c) => setConn({ ...conn, config: c })} />

  return <Report brand={current} cfg={cfg} />
}

// ---------- property + site picker ----------
// ---------- the report ----------
function Report({ brand, cfg }) {
  const navigate = useNavigate()
  const { range } = useDates()
  const [gsc, setGsc] = useState({ totals: null, byDate: [], queries: [] })
  const [ga4, setGa4] = useState({ totals: null, channels: [], pages: [] })
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState('')
  const [focus, setFocus] = useState(null) // 'clicks'|'impressions'|'traffic'|'engagement'
  const daily = useRef(null); const queriesRef = useRef(null); const ga4Ref = useRef(null)

  useEffect(() => {
    let alive = true
    setLoading(true); setErr('')
    const { startDate, endDate } = range
    Promise.allSettled([
      gscTotals(brand.id, cfg.gsc_site, startDate, endDate),
      gscByDate(brand.id, cfg.gsc_site, startDate, endDate),
      gscTopQueries(brand.id, cfg.gsc_site, startDate, endDate),
      ga4Totals(brand.id, cfg.ga4_property, startDate, endDate),
      ga4Channels(brand.id, cfg.ga4_property, startDate, endDate),
      ga4LandingPages(brand.id, cfg.ga4_property, startDate, endDate),
    ]).then((r) => {
      if (!alive) return
      const val = (i, d) => (r[i].status === 'fulfilled' ? r[i].value : d)
      setGsc({ totals: val(0, null), byDate: val(1, []), queries: val(2, []) })
      setGa4({ totals: val(3, null), channels: val(4, []), pages: val(5, []) })
      const failed = r.find((x) => x.status === 'rejected')
      if (failed) setErr(failed.reason?.message || 'Some data could not load.')
      setLoading(false)
    })
    return () => { alive = false }
  }, [brand.id, cfg.gsc_site, cfg.ga4_property, range])

  function go(which, ref) { setFocus(which); ref?.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }

  const t = gsc.totals || {}; const g = ga4.totals || {}
  const chartMetric = focus === 'impressions' ? 'impressions' : 'clicks'

  return (
    <div>
      <div className="pagehead">
        <h2>Analytics</h2>
        <p>{brand.name} · {ddmmmyy(range.startDate)} – {ddmmmyy(range.endDate)}</p>
      </div>

      {/* date range (shared across the suite) */}
      <DateBar />

      {err && <div className="banner err" style={{ marginTop: 14 }}>{err}</div>}
      {loading && <div className="muted">Loading analytics…</div>}

      {/* Search Console */}
      <h3 className="sech">Search Console</h3>
      <div className="metric-row">
        <Metric src="Search Console" n={int(t.clicks)} l="Organic clicks" on={focus === 'clicks'} onClick={() => go('clicks', daily)} />
        <Metric src="Search Console" n={int(t.impressions)} l="Impressions" on={focus === 'impressions'} onClick={() => go('impressions', daily)} />
        <Metric src="Search Console" n={pct(t.ctr)} l="Average CTR" on={focus === 'ctr'} onClick={() => go('ctr', queriesRef)} />
        <Metric src="Search Console" n={pos(t.position)} l="Average position" on={focus === 'pos'} onClick={() => go('pos', queriesRef)} />
      </div>

      {/* GA4 */}
      <h3 className="sech">Google Analytics</h3>
      <div className="metric-row">
        <Metric src="GA4" n={int(g.activeUsers)} l="Active users" on={focus === 'traffic'} onClick={() => go('traffic', ga4Ref)} />
        <Metric src="GA4" n={int(g.sessions)} l="Sessions" on={focus === 'traffic'} onClick={() => go('traffic', ga4Ref)} />
        <Metric src="GA4" n={int(g.keyEvents)} l="Key events" on={focus === 'traffic'} onClick={() => go('traffic', ga4Ref)} />
        <Metric src="GA4" n={pct(g.engagementRate)} l="Engagement rate" on={focus === 'engagement'} onClick={() => go('engagement', ga4Ref)} />
      </div>

      {/* daily chart */}
      <div className="card" ref={daily} style={{ marginTop: 18 }}>
        <div className="drawer-head"><h3>Daily {chartMetric === 'impressions' ? 'impressions' : 'clicks'}</h3></div>
        <Chart rows={gsc.byDate} metric={chartMetric} />
      </div>

      {/* top queries */}
      <div className="card" ref={queriesRef} style={{ marginTop: 18 }}>
        <div className="drawer-head"><h3>Top queries</h3></div>
        <Table
          head={['Query', 'Clicks', 'Impr.', 'CTR', 'Pos.']}
          rows={gsc.queries.map((r) => [r.query, int(r.clicks), int(r.impressions), pct(r.ctr), pos(r.position)])}
          onRow={(i) => navigate('/rankings?q=' + encodeURIComponent(gsc.queries[i].query))}
          empty="No query data for this range."
        />
      </div>

      {/* GA4 detail */}
      <div className="card" ref={ga4Ref} style={{ marginTop: 18 }}>
        <div className="drawer-head"><h3>Channels</h3></div>
        <Table head={['Channel', 'Sessions', 'Key events']} rows={ga4.channels.map((r) => [r.channel, int(r.sessions), int(r.keyEvents)])}
          onRow={(i) => navigate('/engagement?channel=' + encodeURIComponent(ga4.channels[i].channel))} empty="No channel data." />
      </div>
      <div className="card" style={{ marginTop: 18 }}>
        <div className="drawer-head"><h3>Landing pages</h3></div>
        <Table head={['Landing page', 'Sessions', 'Active users']} rows={ga4.pages.map((r) => [r.page, int(r.sessions), int(r.activeUsers)])}
          onRow={(i) => navigate('/rankings?page=' + encodeURIComponent(ga4.pages[i].page) + '&exact=1')} empty="No landing-page data." />
      </div>
    </div>
  )
}

function Metric({ src, n, l, on, onClick }) {
  return (
    <button className={'metric' + (on ? ' sel' : '')} onClick={onClick}>
      <span className="metric-src">{src}</span>
      <span className="metric-n">{n}</span>
      <span className="metric-l">{l}</span>
      <span className="metric-go">View detail →</span>
    </button>
  )
}

function Chart({ rows, metric }) {
  if (!rows || rows.length === 0) return <div className="drawer-empty">No daily data for this range.</div>
  const max = Math.max(...rows.map((r) => r[metric] || 0), 1)
  return (
    <div className="chart">
      {rows.map((r) => (
        <div className="bar-col" key={r.date} title={`${ddmmmyy(r.date)}: ${Math.round(r[metric]).toLocaleString()}`}>
          <span className="bar-val">{Math.round(r[metric]).toLocaleString()}</span>
          <div className="bar" style={{ height: Math.max(2, Math.round((r[metric] / max) * 120)) }} />
          <span className="bar-x">{ddmmmyy(r.date).slice(0, 6)}</span>
        </div>
      ))}
    </div>
  )
}

function Table({ head, rows, empty }) {
  if (!rows || rows.length === 0) return <div className="drawer-empty">{empty}</div>
  return (
    <div className="tbl-wrap">
      <table className="tbl">
        <thead><tr>{head.map((h, i) => <th key={i} className={i === 0 ? 'l' : 'r'}>{h}</th>)}</tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>{r.map((c, j) => <td key={j} className={j === 0 ? 'l' : 'r'} title={j === 0 ? String(c) : undefined}>{c}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
