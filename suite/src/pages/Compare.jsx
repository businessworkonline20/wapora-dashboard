import { useEffect, useState } from 'react'
import { useBrands } from '../lib/brand.jsx'
import { useConnection } from '../lib/hooks'
import { useDates } from '../lib/dates.jsx'
import SetupPicker from '../components/SetupPicker.jsx'
import { ddmmmyy, precedingRange, pctChange, gscTotals, ga4Totals } from '../lib/google'
import { PageHead, Table, DateBar, ConnectFirst, int, pct, pos } from '../components/ui.jsx'

export default function Compare() {
  const { current } = useBrands()
  const { conn, loading, reload } = useConnection(current, 'google')
  const { range } = useDates()
  const [now, setNow] = useState(null)
  const [prev, setPrev] = useState(null)
  const [busy, setBusy] = useState(false)
  const prior = precedingRange(range)
  const cfg = conn?.config || {}

  useEffect(() => {
    if (!cfg.gsc_site || !cfg.ga4_property) return
    let alive = true; setBusy(true)
    Promise.allSettled([
      gscTotals(current.id, cfg.gsc_site, range.startDate, range.endDate),
      ga4Totals(current.id, cfg.ga4_property, range.startDate, range.endDate),
      gscTotals(current.id, cfg.gsc_site, prior.startDate, prior.endDate),
      ga4Totals(current.id, cfg.ga4_property, prior.startDate, prior.endDate),
    ]).then((r) => {
      if (!alive) return
      const v = (i) => (r[i].status === 'fulfilled' ? r[i].value : {})
      setNow({ ...v(0), ...v(1) }); setPrev({ ...v(2), ...v(3) }); setBusy(false)
    })
  }, [cfg.gsc_site, cfg.ga4_property, current?.id, range])

  if (!current) return <div className="card empty"><h3>No brand selected</h3><p>Pick or add a brand first.</p></div>
  if (loading) return <div className="muted">Loading…</div>
  if (!conn || conn.status !== 'connected') return <ConnectFirst brand={current} what="comparison" />
  if (!cfg.gsc_site || !cfg.ga4_property) return <SetupPicker brand={current} onSaved={reload} />

  const METRICS = [
    { k: 'clicks', l: 'Search clicks', fmt: int, better: 'up' },
    { k: 'impressions', l: 'Impressions', fmt: int, better: 'up' },
    { k: 'ctr', l: 'Average CTR', fmt: pct, better: 'up' },
    { k: 'position', l: 'Average position', fmt: pos, better: 'down' },
    { k: 'activeUsers', l: 'Active users', fmt: int, better: 'up' },
    { k: 'sessions', l: 'Sessions', fmt: int, better: 'up' },
    { k: 'keyEvents', l: 'Key events', fmt: int, better: 'up' },
    { k: 'engagementRate', l: 'Engagement rate', fmt: pct, better: 'up' },
  ]
  const n = now || {}, p = prev || {}
  const changeCell = (m) => {
    const ch = pctChange(n[m.k], p[m.k])
    if (ch === null) return '--'
    const good = m.better === 'up' ? ch >= 0 : ch <= 0
    const arrow = ch > 0 ? '▲' : ch < 0 ? '▼' : ''
    return <span className={good ? 'chg-up' : 'chg-down'}>{arrow} {Math.abs(ch).toFixed(1)}%</span>
  }

  return (
    <div>
      <PageHead title="Compare performance" sub={`${current.name} · ${ddmmmyy(range.startDate)}–${ddmmmyy(range.endDate)} vs ${ddmmmyy(prior.startDate)}–${ddmmmyy(prior.endDate)}`} />
      <DateBar />
      <div className="card" style={{ marginTop: 16 }}>
        <div className="drawer-head"><h3>This period vs the period before</h3></div>
        <Table
          head={['Metric', 'Current', 'Previous', 'Change']}
          rows={METRICS.map((m) => [m.l, busy ? '…' : m.fmt(n[m.k]), busy ? '…' : m.fmt(p[m.k]), busy ? '' : changeCell(m)])}
        />
      </div>
      <p className="muted">The previous period is the equal-length window immediately before the selected one. Position improving means a lower number.</p>
    </div>
  )
}
