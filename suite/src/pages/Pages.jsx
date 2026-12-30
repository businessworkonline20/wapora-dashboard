import { Fragment, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useBrands } from '../lib/brand.jsx'
import { useConnection } from '../lib/hooks'
import { useDates } from '../lib/dates.jsx'
import SetupPicker from '../components/SetupPicker.jsx'
import { defaultRange, ddmmmyy, gscPages, urlInspect } from '../lib/google'
import { discoverSitemap } from '../lib/tools'
import { listInspections, addTrackedUrls, saveInspection } from '../lib/data'
import { PageHead, Metric, ConnectFirst, int, pos } from '../components/ui.jsx'

const INSPECT_CAP = 200 // URLs per bulk run (Google quota-friendly)
const isIndexed = (r) => r.verdict === 'PASS'
const isChecked = (r) => !!r.checked_at
const strip = (u) => (u || '').replace(/^https?:\/\/[^/]+/, '') || '/'

export default function Pages() {
  const { current } = useBrands()
  const navigate = useNavigate()
  const { conn, loading, reload } = useConnection(current, 'google')
  const { range } = useDates()
  const [inv, setInv] = useState(null)          // stored inspection rows
  const [live, setLive] = useState([])          // live GSC pages for the range
  const [busy, setBusy] = useState(false)
  const [scan, setScan] = useState(null)        // { total, done, ok, fail, label }
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const [q, setQ] = useState('')
  const [statusF, setStatusF] = useState('all')
  const [sourceF, setSourceF] = useState('all')
  const [sort, setSort] = useState('impressions')
  const [newUrl, setNewUrl] = useState('')
  const [open, setOpen] = useState(null)

  const site = conn?.config?.gsc_site
  const origin = site ? site.replace(/^sc-domain:/, 'https://').replace(/\/$/, '') : ''

  function loadInv() { if (site) listInspections(current.id).then(({ data }) => setInv(data)) }
  useEffect(() => {
    if (!site) return
    setInv(null)
    listInspections(current.id).then(({ data }) => setInv(data))
    gscPages(current.id, site, range.startDate, range.endDate).then(setLive).catch(() => setLive([]))
  }, [site, current?.id, range])

  // merge stored inventory + live GSC pages into one list keyed by URL
  const inventory = useMemo(() => {
    const m = new Map()
    for (const r of inv || []) m.set(r.url, { url: r.url, source: r.source, verdict: r.verdict, coverage: r.coverage, robots: r.robots, last_crawl: r.last_crawl, checked_at: r.checked_at, clicks: null, impressions: null, position: null })
    for (const p of live) {
      const e = m.get(p.page) || { url: p.page, source: 'search' }
      e.clicks = p.clicks; e.impressions = p.impressions; e.position = p.position
      if (!e.source) e.source = 'search'; else if (!e.source.includes('search') && e.source !== 'both') e.source = e.source === 'sitemap' ? 'both' : e.source
      m.set(p.page, e)
    }
    return [...m.values()]
  }, [inv, live])

  const counts = useMemo(() => ({
    known: inventory.length,
    indexed: inventory.filter(isIndexed).length,
    notIndexed: inventory.filter((r) => isChecked(r) && !isIndexed(r)).length,
    notChecked: inventory.filter((r) => !isChecked(r)).length,
  }), [inventory])

  const filtered = useMemo(() => {
    let f = inventory
    if (q.trim()) f = f.filter((r) => r.url.toLowerCase().includes(q.trim().toLowerCase()) || (r.coverage || '').toLowerCase().includes(q.trim().toLowerCase()))
    if (statusF === 'indexed') f = f.filter(isIndexed)
    else if (statusF === 'notindexed') f = f.filter((r) => isChecked(r) && !isIndexed(r))
    else if (statusF === 'notchecked') f = f.filter((r) => !isChecked(r))
    if (sourceF !== 'all') f = f.filter((r) => (r.source || '').includes(sourceF))
    const key = sort === 'url' ? null : sort
    return [...f].sort((a, b) => key ? ((b[key] ?? -1) - (a[key] ?? -1)) : a.url.localeCompare(b.url))
  }, [inventory, q, statusF, sourceF, sort])

  if (!current) return <div className="card empty"><h3>No brand selected</h3><p>Pick or add a brand first.</p></div>
  if (loading || inv === null) return <div className="muted">Loading…</div>
  if (!conn || conn.status !== 'connected') return <ConnectFirst brand={current} what="page inventory" />
  if (!conn.config?.gsc_site || !conn.config?.ga4_property) return <SetupPicker brand={current} onSaved={reload} />

  // ---- actions ----
  async function inspectList(urls, label) {
    if (!urls.length) { setMsg('Nothing to inspect.'); return }
    const slice = urls.slice(0, INSPECT_CAP)
    setBusy(true); setErr(''); setMsg('')
    setScan({ total: slice.length, done: 0, ok: 0, fail: 0, label })
    let ok = 0, fail = 0
    for (let i = 0; i < slice.length; i++) {
      try {
        const r = await urlInspect(current.id, site, slice[i])
        await saveInspection(current.id, slice[i], { verdict: r.verdict, coverage: r.coverage, robots: r.robots, last_crawl: r.lastCrawl })
        ok++
      } catch { fail++ }
      setScan({ total: slice.length, done: i + 1, ok, fail, label })
    }
    setBusy(false)
    setMsg(`${label}: ${ok} checked${fail ? `, ${fail} failed` : ''}${urls.length > INSPECT_CAP ? ` (${urls.length - INSPECT_CAP} left — run again)` : ''}.`)
    loadInv()
  }
  async function discover() {
    setBusy(true); setErr(''); setMsg('')
    try {
      const { urls, found } = await discoverSitemap(origin)
      if (!found || !urls?.length) { setErr('No sitemap found at ' + origin + '/sitemap.xml'); setBusy(false); return }
      await addTrackedUrls(current.id, urls, 'sitemap')
      setMsg(`Discovered ${urls.length} URLs from the sitemap.`)
      loadInv()
    } catch (e) { setErr(e.message) }
    setBusy(false)
  }
  const uncheckedUrls = () => inventory.filter((r) => !isChecked(r)).map((r) => r.url)
  async function addPage(alsoInspect) {
    let u = newUrl.trim(); if (!u) return
    if (!/^https?:\/\//i.test(u)) u = origin + (u.startsWith('/') ? u : '/' + u)
    await addTrackedUrls(current.id, [u], 'manual'); setNewUrl('')
    if (alsoInspect) await inspectList([u], 'Inspect')
    else { setMsg('Added ' + strip(u)); loadInv() }
  }
  async function inspectOne(url) { await inspectList([url], 'Recheck') ; setOpen(url) }
  async function requestIndexing(url) {
    // Google's /inspect deep link is an in-app route and 404s on a cold tab load,
    // so open the property (works cold) and copy the URL to paste into the inspect bar.
    try { await navigator.clipboard.writeText(url) } catch {}
    window.open(`https://search.google.com/search-console?resource_id=${encodeURIComponent(site)}`, '_blank', 'noopener')
    setMsg('Opened Search Console and copied the URL. Paste it into the "Inspect any URL" bar at the top, then click "Request indexing".')
  }
  function exportCsv() {
    const head = ['URL', 'Source', 'Status', 'Reason', 'Last crawl', 'Clicks', 'Impressions', 'Position']
    const lines = [head.join(',')].concat(filtered.map((r) => [
      r.url, r.source || '', !isChecked(r) ? 'Not checked' : isIndexed(r) ? 'Indexed' : 'Not indexed',
      (r.coverage || '').replace(/,/g, ';'), r.last_crawl ? ddmmmyy(r.last_crawl.slice(0, 10)) : '',
      r.clicks ?? '', r.impressions ?? '', r.position != null ? r.position.toFixed(1) : '',
    ].map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')))
    const blob = new Blob([lines.join('\n')], { type: 'text/csv' })
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${current.name}-pages.csv`; a.click()
  }

  const statusTag = (r) => !isChecked(r)
    ? <span className="tag">Not checked</span>
    : isIndexed(r) ? <span className="tag ok">Indexed</span> : <span className="tag bad">Not indexed</span>

  return (
    <div>
      <div className="pagehead-row">
        <PageHead title="Pages & indexing" sub={`${current.name} · ${ddmmmyy(range.startDate)} – ${ddmmmyy(range.endDate)} · Google data`} />
        <div className="btn-row">
          <button className="mini" disabled={busy} onClick={discover}>Discover sitemap</button>
          <button className="mini" disabled={busy} onClick={() => inspectList(uncheckedUrls().slice(0, 10), 'Inspect next 10')}>Inspect next 10</button>
          <button className="primary mini" disabled={busy} onClick={() => inspectList(uncheckedUrls(), 'Inspect all unchecked')}>Inspect all unchecked</button>
          <button className="mini" disabled={busy} onClick={() => inspectList(inventory.map((r) => r.url), 'Recheck all')}>Recheck all</button>
        </div>
      </div>

      {err && <div className="banner err">{err}</div>}
      {msg && <div className="banner ok">{msg}</div>}

      {/* scan progress */}
      {scan && (
        <div className="card" style={{ marginBottom: 16 }}>
          <div className="drawer-head"><h3>{busy ? 'Scanning…' : 'Scan complete'}</h3><span className="muted">{scan.done}/{scan.total} · {scan.ok} ok{scan.fail ? ` · ${scan.fail} failed` : ''}</span></div>
          <div className="progress"><div className="progress-bar" style={{ width: `${Math.round((scan.done / scan.total) * 100)}%` }} /></div>
        </div>
      )}

      {/* stat cards (click to filter) */}
      <div className="metric-row">
        <Metric n={int(counts.known)} l="Known URLs" on={statusF === 'all'} onClick={() => setStatusF('all')} />
        <Metric n={int(counts.indexed)} l="Indexed" on={statusF === 'indexed'} onClick={() => setStatusF('indexed')} />
        <Metric n={int(counts.notIndexed)} l="Not indexed" on={statusF === 'notindexed'} onClick={() => setStatusF('notindexed')} />
        <Metric n={int(counts.notChecked)} l="Not checked" on={statusF === 'notchecked'} onClick={() => setStatusF('notchecked')} />
      </div>

      {/* add a page */}
      <div className="card" style={{ marginTop: 16 }}>
        <div className="drawer-head"><h3>Add a page</h3></div>
        <div className="filters">
          <input placeholder={`${origin}/new-page`} value={newUrl} onChange={(e) => setNewUrl(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addPage(true)} style={{ flex: 1, minWidth: 240 }} />
          <button className="primary" disabled={busy} onClick={() => addPage(true)}>Add & inspect</button>
          <button className="ghost" disabled={busy} onClick={() => addPage(false)}>Add URL only</button>
        </div>
        <p className="muted">Track any published URL before it appears in the sitemap. "Request indexing" copies the URL and opens Google Search Console — paste it into the inspect bar and submit there (Google doesn't allow bulk indexing by API).</p>
      </div>

      {/* filters */}
      <div className="card" style={{ marginTop: 16 }}>
        <div className="filters">
          <input placeholder="Search URLs or reasons…" value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: 1, minWidth: 200 }} />
          <select value={statusF} onChange={(e) => setStatusF(e.target.value)}>
            <option value="all">All statuses</option><option value="indexed">Indexed</option><option value="notindexed">Not indexed</option><option value="notchecked">Not checked</option>
          </select>
          <select value={sourceF} onChange={(e) => setSourceF(e.target.value)}>
            <option value="all">All sources</option><option value="sitemap">Sitemap</option><option value="search">Search</option><option value="manual">Manual</option>
          </select>
          <select value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="impressions">Most impressions</option><option value="clicks">Most clicks</option><option value="position">Best position</option><option value="url">URL</option>
          </select>
          <button className="ghost" onClick={() => { setQ(''); setStatusF('all'); setSourceF('all') }}>Clear</button>
          <button className="mini" onClick={exportCsv}>Export CSV</button>
        </div>
      </div>

      {/* inventory table */}
      <div className="card" style={{ marginTop: 16 }}>
        <div className="drawer-head"><h3>Page inventory</h3><span className="muted">{filtered.length} of {counts.known}</span></div>
        {filtered.length === 0 ? <div className="drawer-empty">No URLs yet. Try "Discover sitemap" or add a page.</div> : (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th className="l">Page URL / source</th><th className="l">Index status</th><th className="r">Last crawl</th><th className="r">Clicks</th><th className="r">Impr.</th><th className="r">Pos.</th><th className="r">Actions</th></tr></thead>
              <tbody>
                {filtered.slice(0, 200).map((r) => (
                  <Fragment key={r.url}>
                    <tr>
                      <td className="l"><a className="link" onClick={() => navigate('/rankings?page=' + encodeURIComponent(r.url) + '&exact=1')} title={r.url}>{strip(r.url)}</a><div className="src">{r.source || 'search'}</div></td>
                      <td className="l">{statusTag(r)}{r.coverage && <div className="src">{r.coverage}</div>}</td>
                      <td className="r">{r.last_crawl ? ddmmmyy(r.last_crawl.slice(0, 10)) : '--'}</td>
                      <td className="r">{r.clicks == null ? '--' : int(r.clicks)}</td>
                      <td className="r">{r.impressions == null ? '--' : int(r.impressions)}</td>
                      <td className="r">{r.position == null ? '--' : pos(r.position)}</td>
                      <td className="r">
                        <div className="row-acts">
                          <button className="mini" disabled={busy} onClick={() => inspectOne(r.url)}>{isChecked(r) ? 'Recheck' : 'Inspect'}</button>
                          <button className="mini" onClick={() => setOpen(open === r.url ? null : r.url)}>Details</button>
                          <button className="mini" onClick={() => navigate('/rankings?page=' + encodeURIComponent(r.url) + '&exact=1')}>Keywords</button>
                          <button className="mini" onClick={() => requestIndexing(r.url)}>Request indexing ↗</button>
                        </div>
                      </td>
                    </tr>
                    {open === r.url && (
                      <tr><td colSpan={7} className="l"><div className="insp">
                        <span>Verdict: {r.verdict || '--'}</span><span>Coverage: {r.coverage || '--'}</span>
                        <span>Robots: {r.robots || '--'}</span><span>Source: {r.source || 'search'}</span>
                        <span>Checked: {r.checked_at ? ddmmmyy(r.checked_at.slice(0, 10)) : 'never'}</span>
                      </div></td></tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {filtered.length > 200 && <p className="muted">Showing first 200. Use filters to narrow.</p>}
      </div>
      <p className="muted">Inspection reads Google's stored index status, not a live test. Indexing is requested in Search Console, never automatically.</p>
    </div>
  )
}
