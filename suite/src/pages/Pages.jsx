import { Fragment, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useBrands } from '../lib/brand.jsx'
import { useConnection } from '../lib/hooks'
import { useDates } from '../lib/dates.jsx'
import SetupPicker from '../components/SetupPicker.jsx'
import { defaultRange, ddmmmyy, gscPages, urlInspect } from '../lib/google'
import { PageHead, Metric, DateBar, ConnectFirst, int, pct, pos } from '../components/ui.jsx'

export default function Pages() {
  const { current } = useBrands()
  const navigate = useNavigate()
  const { conn, loading, reload } = useConnection(current, 'google')
  const { range } = useDates()
  const [pages, setPages] = useState([])
  const [busy, setBusy] = useState(true)
  const [err, setErr] = useState('')
  const [q, setQ] = useState('')
  const [insp, setInsp] = useState({}) // page -> 'loading'|result
  const [open, setOpen] = useState(null)

  const site = conn?.config?.gsc_site

  useEffect(() => {
    if (!site) return
    let alive = true; setBusy(true); setErr('')
    gscPages(current.id, site, range.startDate, range.endDate)
      .then((d) => { if (alive) { setPages(d); setBusy(false) } })
      .catch((e) => { if (alive) { setErr(e.message); setPages([]); setBusy(false) } })
    return () => { alive = false }
  }, [site, current?.id, range])

  const view = useMemo(() => {
    const f = q.trim() ? pages.filter((p) => p.page.toLowerCase().includes(q.trim().toLowerCase())) : pages
    return f
  }, [pages, q])

  if (!current) return <div className="card empty"><h3>No brand selected</h3><p>Pick or add a brand first.</p></div>
  if (loading) return <div className="muted">Loading…</div>
  if (!conn || conn.status !== 'connected') return <ConnectFirst brand={current} what="page inventory" />
  if (!conn.config?.gsc_site || !conn.config?.ga4_property) return <SetupPicker brand={current} onSaved={reload} />

  async function inspect(page) {
    setInsp((s) => ({ ...s, [page]: 'loading' })); setOpen(page)
    try { const r = await urlInspect(current.id, site, page); setInsp((s) => ({ ...s, [page]: r })) }
    catch (e) { setInsp((s) => ({ ...s, [page]: { error: e.message } })) }
  }

  const strip = (u) => u.replace(/^https?:\/\/[^/]+/, '') || '/'

  return (
    <div>
      <PageHead title="Pages & indexing" sub={`${current.name} · ${ddmmmyy(range.startDate)} – ${ddmmmyy(range.endDate)}`} />
      <DateBar />
      {err && <div className="banner err" style={{ marginTop: 14 }}>{err}</div>}

      <div className="metric-row" style={{ marginTop: 18 }}>
        <Metric n={int(pages.length)} l="Known pages" />
        <Metric n={int(pages.filter((p) => p.clicks > 0).length)} l="Pages with clicks" />
        <Metric n={int(pages.reduce((a, p) => a + p.clicks, 0))} l="Total clicks" />
        <Metric n={int(pages.reduce((a, p) => a + p.impressions, 0))} l="Total impressions" />
      </div>

      <div className="card" style={{ marginTop: 18 }}>
        <div className="filters" style={{ marginBottom: 10 }}>
          <input placeholder="Search page path…" value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: 1, minWidth: 220 }} />
        </div>
        {view.length === 0 ? <div className="drawer-empty">{busy ? 'Loading…' : 'No pages for this range.'}</div> : (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th className="l">Page</th><th className="r">Clicks</th><th className="r">Impr.</th><th className="r">Pos.</th><th className="r">Index</th></tr></thead>
              <tbody>
                {view.map((p) => {
                  const r = insp[p.page]
                  return (
                    <Fragment key={p.page}>
                      <tr>
                        <td className="l" title={'See keywords for ' + p.page}><a className="link" onClick={() => navigate('/rankings?page=' + encodeURIComponent(p.page) + '&exact=1')}>{strip(p.page)}</a></td>
                        <td className="r">{int(p.clicks)}</td>
                        <td className="r">{int(p.impressions)}</td>
                        <td className="r">{pos(p.position)}</td>
                        <td className="r"><button className="mini" onClick={() => inspect(p.page)}>{r === 'loading' ? '…' : r && !r.error ? 'Recheck' : 'Inspect'}</button></td>
                      </tr>
                      {open === p.page && r && r !== 'loading' && (
                        <tr><td colSpan={5} className="l">
                          {r.error ? <span className="tag bad">{r.error}</span> : (
                            <div className="insp">
                              <span className={'tag ' + (/PASS/i.test(r.verdict || '') ? 'ok' : 'bad')}>{r.verdict || 'Unknown'}</span>
                              <span>Coverage: {r.coverage || '--'}</span>
                              <span>Robots: {r.robots || '--'}</span>
                              <span>Last crawl: {r.lastCrawl ? ddmmmyy(r.lastCrawl.slice(0, 10)) : '--'}</span>
                            </div>
                          )}
                        </td></tr>
                      )}
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <p className="muted">Inspection reads Google's stored index status, not a live test. Request indexing in Search Console itself.</p>
    </div>
  )
}
