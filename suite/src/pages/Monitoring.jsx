import { useState, useEffect, useRef } from 'react'
import { useBrands } from '../lib/brand.jsx'
import { useConnection } from '../lib/hooks'
import { saveConnectionConfig } from '../lib/data'
import { defaultRange, ddmmmyy, gscTotals, ga4Totals } from '../lib/google'
import { runAudit, runSitemap } from '../lib/tools'
import { PageHead, Metric, Table, int } from '../components/ui.jsx'

const HISTORY_MAX = 30

export default function Monitoring() {
  const { current } = useBrands()
  const { conn } = useConnection(current, 'google')
  const [res, setRes] = useState(null)
  const [history, setHistory] = useState([])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const loaded = useRef(false)

  const cfg = conn?.config || {}
  const lastRun = cfg.last_monitor
  const site = current?.website

  // Load saved history once the connection resolves.
  useEffect(() => {
    if (!loaded.current && Array.isArray(cfg.monitor_history)) {
      setHistory(cfg.monitor_history)
      loaded.current = true
    }
  }, [conn]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!current) return <div className="card empty"><h3>No brand selected</h3><p>Pick or add a brand first.</p></div>

  async function run() {
    setBusy(true); setErr(''); setRes(null)
    const r = defaultRange(28)
    const tasks = []
    tasks.push(site ? runAudit(site).catch(() => null) : Promise.resolve(null))
    tasks.push(site ? runSitemap(site).catch(() => null) : Promise.resolve(null))
    tasks.push(cfg.gsc_site ? gscTotals(current.id, cfg.gsc_site, r.startDate, r.endDate).catch(() => null) : Promise.resolve(null))
    tasks.push(cfg.ga4_property ? ga4Totals(current.id, cfg.ga4_property, r.startDate, r.endDate).catch(() => null) : Promise.resolve(null))
    const [home, sitemap, gsc, ga4] = await Promise.all(tasks)
    const out = {
      at: new Date().toISOString(),
      homeStatus: home?.status ?? null,
      homeTitle: home?.title ?? null,
      sitemapCount: sitemap?.found ? sitemap.count : null,
      clicks: gsc?.clicks ?? null, impressions: gsc?.impressions ?? null,
      users: ga4?.activeUsers ?? null, sessions: ga4?.sessions ?? null,
    }
    // Compact entry for the persisted history log.
    const entry = { at: out.at, homeStatus: out.homeStatus, sitemapCount: out.sitemapCount, clicks: out.clicks, users: out.users }
    const nextHistory = [entry, ...history].slice(0, HISTORY_MAX)
    setRes(out); setHistory(nextHistory); setBusy(false)
    if (conn) saveConnectionConfig(current.id, 'google', { last_monitor: entry, monitor_history: nextHistory })
    if (!site) setErr('Set a website on this brand to check the homepage and sitemap.')
  }

  const d = res
  const okStatus = (s) => (s === null || s === undefined ? '--' : (s >= 200 && s < 400 ? s + ' OK' : s + ' !'))
  const histRows = history.map((h) => [
    ddmmmyy(h.at.slice(0, 10)),
    okStatus(h.homeStatus),
    h.sitemapCount === null || h.sitemapCount === undefined ? '--' : int(h.sitemapCount),
    int(h.clicks),
    int(h.users),
  ])

  return (
    <div>
      <PageHead title="Monitoring" sub={`${current.name} · site health check + history`} />
      <div className="card">
        <div className="filters">
          <button className="primary" disabled={busy} onClick={run}>{busy ? 'Running check…' : 'Run check now'}</button>
          {lastRun && !res && <span className="muted">Last run {ddmmmyy(lastRun.at.slice(0, 10))} · homepage {lastRun.homeStatus ?? '--'} · sitemap {lastRun.sitemapCount ?? '--'}</span>}
        </div>
      </div>
      {err && <div className="banner err" style={{ marginTop: 14 }}>{err}</div>}

      {d && (
        <>
          <h3 className="sech">Latest check</h3>
          <div className="metric-row">
            <Metric n={d.homeStatus ?? '--'} l="Homepage HTTP" />
            <Metric n={d.sitemapCount === null ? '--' : int(d.sitemapCount)} l="Sitemap URLs" />
            <Metric src="Search Console" n={int(d.clicks)} l="Clicks (28d)" />
            <Metric src="GA4" n={int(d.users)} l="Active users (28d)" />
          </div>
          <p className="muted">Checked {ddmmmyy(d.at.slice(0, 10))}. A one-off snapshot, not continuous coverage.</p>
        </>
      )}

      {history.length > 0 && (
        <>
          <h3 className="sech">History <span className="muted" style={{ fontWeight: 400 }}>· last {history.length} run{history.length === 1 ? '' : 's'}</span></h3>
          <Table
            head={['Date', 'Homepage', 'Sitemap URLs', 'Clicks 28d', 'Active users 28d']}
            rows={histRows}
            empty="No checks run yet."
          />
          <p className="muted">History is kept per brand (last {HISTORY_MAX} runs). Each "Run check now" adds a row.</p>
        </>
      )}

      {!d && !busy && history.length === 0 && (
        <div className="card hint" style={{ marginTop: 14 }}>Run a check to see {current.name}'s homepage status, sitemap size, and 28-day search + analytics totals. Each run is logged below so you can watch it over time.</div>
      )}
    </div>
  )
}
