import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useBrands } from '../lib/brand.jsx'
import { useConnection } from '../lib/hooks'
import { defaultRange, ddmmmyy, gscQueryPage } from '../lib/google'
import { PageHead, Metric, Table, DateBar, ConnectFirst, int, pct, pos } from '../components/ui.jsx'

const BANDS = [
  { id: 'all', l: 'All positions', test: () => true },
  { id: 'top3', l: 'Top 3', test: (p) => p <= 3 },
  { id: 'top10', l: 'Top 10', test: (p) => p <= 10 },
  { id: '1120', l: '11–20', test: (p) => p > 10 && p <= 20 },
  { id: '21', l: '21+', test: (p) => p > 20 },
]
const SORTS = [
  { id: 'clicks', l: 'Clicks' }, { id: 'impressions', l: 'Impressions' },
  { id: 'ctr', l: 'CTR' }, { id: 'position', l: 'Best position' },
]

export default function Rankings() {
  const { current } = useBrands()
  const { conn, loading } = useConnection(current, 'google')
  const [sp] = useSearchParams()
  const [range, setRange] = useState(() => defaultRange(28))
  const [preset, setPreset] = useState(28)
  const [custom, setCustom] = useState({ from: range.startDate, to: range.endDate })
  const [q, setQ] = useState(''); const [pg, setPg] = useState(''); const [exact, setExact] = useState(false)
  const [band, setBand] = useState('all'); const [sort, setSort] = useState('clicks')
  const [rows, setRows] = useState(null); const [busy, setBusy] = useState(false); const [err, setErr] = useState('')
  const initRef = useRef(false)

  const site = conn?.config?.gsc_site

  async function run(qv, pv, ex, r) {
    if (!site) return
    setBusy(true); setErr('')
    try { setRows(await gscQueryPage(current.id, site, r.startDate, r.endDate, { query: (qv || '').trim(), page: (pv || '').trim(), exact: ex })) }
    catch (e) { setErr(e.message); setRows([]) }
    setBusy(false)
  }

  // Prefill + auto-search from a drill-down link (?q=, ?page=, ?exact=1).
  useEffect(() => {
    if (initRef.current || !site) return
    initRef.current = true
    const qp = sp.get('q') || '', pp = sp.get('page') || '', ex = sp.get('exact') === '1'
    if (qp || pp) { setQ(qp); setPg(pp); setExact(ex); run(qp, pp, ex, range) }
  }, [site])

  if (!current) return <div className="card empty"><h3>No brand selected</h3><p>Pick or add a brand first.</p></div>
  if (loading) return <div className="muted">Loading…</div>
  if (!conn || conn.status !== 'connected' || !site) return <ConnectFirst brand={current} what="rankings" />

  function search(r = range) { return run(q, pg, exact, r) }
  function applyPreset(d) { setPreset(d); const r = defaultRange(d); setRange(r); if (rows) search(r) }
  function applyCustom() {
    if (!custom.from || !custom.to || custom.from > custom.to) return
    setPreset(0); const r = { startDate: custom.from, endDate: custom.to }; setRange(r); if (rows) search(r)
  }
  // click a result row to re-search that keyword
  function reSearch(i) { const row = filtered[i]; if (!row) return; setQ(row.query); setPg(''); setExact(false); run(row.query, '', false, range) }

  const filtered = useMemo(() => {
    if (!rows) return []
    const b = BANDS.find((x) => x.id === band)
    const f = rows.filter((r) => b.test(r.position))
    const dir = sort === 'position' ? 1 : -1
    return [...f].sort((a, z) => (a[sort] - z[sort]) * dir)
  }, [rows, band, sort])

  const distinctKw = rows ? new Set(rows.map((r) => r.query)).size : null
  const distinctUrl = rows ? new Set(rows.map((r) => r.page)).size : null
  const top10 = rows ? rows.filter((r) => r.position <= 10).length : null

  return (
    <div>
      <PageHead title="Rankings explorer" sub={`${current.name} · ${ddmmmyy(range.startDate)} – ${ddmmmyy(range.endDate)}`} />
      <DateBar preset={preset} onPreset={applyPreset} custom={custom} setCustom={setCustom} onCustom={applyCustom} />

      <div className="card" style={{ marginTop: 14 }}>
        <div className="filters">
          <input placeholder="Keyword contains…" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && search()} />
          <input placeholder="Page URL or slug…" value={pg} onChange={(e) => setPg(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && search()} />
          <label className="chk"><input type="checkbox" checked={exact} onChange={(e) => setExact(e.target.checked)} /> Exact full URL</label>
          <button className="primary" disabled={busy} onClick={() => search()}>{busy ? 'Searching…' : 'Search rankings'}</button>
          {rows && <button className="ghost" onClick={() => { setQ(''); setPg(''); setExact(false); setBand('all') }}>Clear</button>}
        </div>
        <div className="filters" style={{ marginTop: 10 }}>
          {BANDS.map((b) => <button key={b.id} className={'chip' + (band === b.id ? ' on' : '')} onClick={() => setBand(b.id)}>{b.l}</button>)}
          <span className="custom">
            Sort
            <select value={sort} onChange={(e) => setSort(e.target.value)}>{SORTS.map((s) => <option key={s.id} value={s.id}>{s.l}</option>)}</select>
          </span>
        </div>
      </div>

      {err && <div className="banner err" style={{ marginTop: 14 }}>{err}</div>}

      {rows && (
        <>
          <div className="metric-row" style={{ marginTop: 18 }}>
            <Metric n={int(filtered.length)} l="Loaded pairs" />
            <Metric n={int(distinctKw)} l="Distinct keywords" />
            <Metric n={int(distinctUrl)} l="Ranking URLs" />
            <Metric n={int(top10)} l="Top-10 pairs" />
          </div>
          <div className="card" style={{ marginTop: 18 }}>
            <div className="drawer-head"><h3>Keyword rankings</h3></div>
            <Table
              head={['Keyword', 'Ranking URL', 'Clicks', 'Impr.', 'CTR', 'Pos.']}
              rows={filtered.map((r) => [r.query, r.page.replace(/^https?:\/\/[^/]+/, '') || '/', int(r.clicks), int(r.impressions), pct(r.ctr), pos(r.position)])}
              onRow={reSearch}
              empty="No rows. Run a search, or widen the position band."
            />
          </div>
          <p className="muted">Tap a row to re-search that keyword. Ranking is historical average position over the period, not a live SERP check.</p>
        </>
      )}
      {!rows && !busy && <div className="card hint" style={{ marginTop: 14 }}>Search by keyword or page to load rankings for {current.name}.</div>}
    </div>
  )
}
