import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useBrands } from '../lib/brand.jsx'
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
  const [range, setRange] = useState(() => defaultRange(28))
  const [preset, setPreset] = useState(28)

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
    return <SetupPicker brand={current} conn={conn} onSaved={(c) => setConn({ ...conn, config: c })} />

  return <Report brand={current} cfg={cfg} range={range} setRange={setRange} preset={preset} setPreset={setPreset} />
}

// ---------- property + site picker ----------
function SetupPicker({ brand, onSaved }) {
  const [props, setProps] = useState(null)
  const [sites, setSites] = useState(null)
  const [ga4, setGa4] = useState('')
  const [gsc, setGsc] = useState('')
  const [err, setErr] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    listGa4Properties(brand.id).then(setProps).catch((e) => { setProps([]); setErr(e.message) })
    listGscSites(brand.id).then(setSites).catch((e) => { setSites([]); setErr(e.message) })
  }, [brand.id])

  async function save() {
    setSaving(true); setErr('')
    const { config, error } = await saveConnectionConfig(brand.id, 'google', { ga4_property: ga4, gsc_site: gsc })
    setSaving(false)
    if (error) setErr('Could not save. Try again.')
    else onSaved(config)
  }

  return (
    <div>
      <div className="pagehead"><h2>Set up analytics</h2><p>Pick which property and site {brand.name} should report on.</p></div>
      {err && <div className="banner err">{err}</div>}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 4, maxWidth: 520 }}>
        <label>GA4 property</label>
        <select value={ga4} onChange={(e) => setGa4(e.target.value)}>
          <option value="">{props === null ? 'Loading…' : 'Select a property'}</option>
          {(props || []).map((p) => <option key={p.id} value={p.id}>{p.label} ({p.id})</option>)}
        </select>
        <label style={{ marginTop: 10 }}>Search Console site</label>
        <select value={gsc} onChange={(e) => setGsc(e.target.value)}>
          <option value="">{sites === null ? 'Loading…' : 'Select a site'}</option>
          {(sites || []).map((s) => <option key={s.site} value={s.site}>{s.site}</option>)}
        </select>
        <button className="primary" style={{ marginTop: 16, alignSelf: 'flex-start' }} disabled={!ga4 || !gsc || saving} onClick={save}>
          {saving ? 'Saving…' : 'Save and load analytics'}
        </button>
      </div>
    </div>
  )
}

// ---------- the report ----------
function Report({ brand, cfg, range, setRange, preset, setPreset }) {
  const navigate = useNavigate()
  const [gsc, setGsc] = useState({ totals: null, byDate: [], queries: [] })
  const [ga4, setGa4] = useState({ totals: null, channels: [], pages: [] })
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState('')
  const [focus, setFocus] = useState(null) // 'clicks'|'impressions'|'traffic'|'engagement'
  const [custom, setCustom] = useState({ from: range.startDate, to: range.endDate })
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

  function applyPreset(d) { setPreset(d); setRange(defaultRange(d)) }
  function applyCustom() {
    if (!custom.from || !custom.to || custom.from > custom.to) return
    setPreset(0); setRange({ startDate: custom.from, endDate: custom.to })
  }
  function go(which, ref) { setFocus(which); ref?.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }

  const t = gsc.totals || {}; const g = ga4.totals || {}
  const chartMetric = focus === 'impressions' ? 'impressions' : 'clicks'

  return (
    <div>
      <div className="pagehead">
        <h2>Analytics</h2>
        <p>{brand.name} · {ddmmmyy(range.startDate)} – {ddmmmyy(range.endDate)}</p>
      </div>

      {/* date range */}
      <div className="daterow">
        {PRESETS.map((p) => (
          <button key={p.d} className={'chip' + (preset === p.d ? ' on' : '')} onClick={() => applyPreset(p.d)}>{p.l}</button>
        ))}
        <span className="custom">
          <input type="date" value={custom.from} max={custom.to} onChange={(e) => setCustom({ ...custom, from: e.target.value })} />
          <input type="date" value={custom.to} min={custom.from} onChange={(e) => setCustom({ ...custom, to: e.target.value })} />
          <button className={'chip' + (preset === 0 ? ' on' : '')} onClick={applyCustom}>Apply</button>
        </span>
      </div>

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
