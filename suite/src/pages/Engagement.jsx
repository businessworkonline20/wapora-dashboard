import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useBrands } from '../lib/brand.jsx'
import { useConnection } from '../lib/hooks'
import { defaultRange, ddmmmyy, ga4Engagement, ga4EngagementTotals } from '../lib/google'
import { PageHead, Metric, Table, DateBar, ConnectFirst, int, secs } from '../components/ui.jsx'

const CHANNELS = ['All channels', 'Organic Search', 'Direct', 'Paid Search', 'Organic Social', 'Paid Social', 'Referral', 'Email', 'Display']
const SORTS = [
  { id: 'views', l: 'Most views' }, { id: 'users', l: 'Most active users' },
  { id: 'perUser', l: 'Longest per user' }, { id: 'perView', l: 'Longest per view' }, { id: 'duration', l: 'Total active time' },
]

export default function Engagement() {
  const { current } = useBrands()
  const { conn, loading } = useConnection(current, 'google')
  const [range, setRange] = useState(() => defaultRange(28))
  const [preset, setPreset] = useState(28)
  const [custom, setCustom] = useState({ from: range.startDate, to: range.endDate })
  const [sp] = useSearchParams()
  const [channel, setChannel] = useState(() => { const c = sp.get('channel'); return c && CHANNELS.includes(c) ? c : 'All channels' })
  const [sort, setSort] = useState('views')
  const [q, setQ] = useState('')
  const [totals, setTotals] = useState(null)
  const [rows, setRows] = useState([])
  const [busy, setBusy] = useState(true)
  const [err, setErr] = useState('')

  const prop = conn?.config?.ga4_property

  useEffect(() => {
    if (!prop) return
    let alive = true
    setBusy(true); setErr('')
    Promise.allSettled([
      ga4EngagementTotals(current.id, prop, range.startDate, range.endDate, channel),
      ga4Engagement(current.id, prop, range.startDate, range.endDate, channel),
    ]).then((r) => {
      if (!alive) return
      setTotals(r[0].status === 'fulfilled' ? r[0].value : null)
      setRows(r[1].status === 'fulfilled' ? r[1].value : [])
      const f = r.find((x) => x.status === 'rejected')
      if (f) setErr(f.reason?.message || 'Some data could not load.')
      setBusy(false)
    })
    return () => { alive = false }
  }, [prop, current?.id, range, channel])

  if (!current) return <div className="card empty"><h3>No brand selected</h3><p>Pick or add a brand first.</p></div>
  if (loading) return <div className="muted">Loading…</div>
  if (!conn || conn.status !== 'connected' || !prop) return <ConnectFirst brand={current} what="page engagement" />

  function applyPreset(d) { setPreset(d); setRange(defaultRange(d)) }
  function applyCustom() {
    if (!custom.from || !custom.to || custom.from > custom.to) return
    setPreset(0); setRange({ startDate: custom.from, endDate: custom.to })
  }

  const view = useMemo(() => {
    const f = q.trim() ? rows.filter((r) => r.page.toLowerCase().includes(q.trim().toLowerCase())) : rows
    return [...f].sort((a, z) => (z[sort] ?? -1) - (a[sort] ?? -1))
  }, [rows, q, sort])

  const t = totals || {}
  return (
    <div>
      <PageHead title="Page engagement" sub={`${current.name} · ${ddmmmyy(range.startDate)} – ${ddmmmyy(range.endDate)}`} />
      <DateBar preset={preset} onPreset={applyPreset} custom={custom} setCustom={setCustom} onCustom={applyCustom} />
      {err && <div className="banner err" style={{ marginTop: 14 }}>{err}</div>}

      <div className="metric-row" style={{ marginTop: 18 }}>
        <Metric src="GA4" n={int(t.views)} l="Page views" />
        <Metric src="GA4" n={int(t.users)} l="Active users (site)" />
        <Metric src="GA4" n={secs(t.perUser)} l="Avg engagement / user" />
        <Metric src="GA4" n={secs(t.perView)} l="Avg engagement / view" />
      </div>

      <div className="card" style={{ marginTop: 18 }}>
        <div className="filters">
          <select value={channel} onChange={(e) => setChannel(e.target.value)}>{CHANNELS.map((c) => <option key={c}>{c}</option>)}</select>
          <input placeholder="Search page path…" value={q} onChange={(e) => setQ(e.target.value)} />
          <span className="custom">Sort <select value={sort} onChange={(e) => setSort(e.target.value)}>{SORTS.map((s) => <option key={s.id} value={s.id}>{s.l}</option>)}</select></span>
        </div>
        <Table
          head={['Page path', 'Views', 'Active users', 'Avg / user', 'Avg / view', 'Total active']}
          rows={view.map((r) => [r.page, int(r.views), int(r.users), secs(r.perUser), secs(r.perView), secs(r.duration)])}
          empty={busy ? 'Loading…' : 'No page data for this range.'}
        />
      </div>
      <p className="muted">Active time is foreground engagement, not elapsed tab-open time. Site-level users are distinct and aren't the sum of the page rows.</p>
    </div>
  )
}
