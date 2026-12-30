import { useEffect, useState } from 'react'
import { useBrands } from '../lib/brand.jsx'
import { useConnection } from '../lib/hooks'
import { useDates } from '../lib/dates.jsx'
import SetupPicker from '../components/SetupPicker.jsx'
import { ddmmmyy, precedingRange, pctChange, gscTotals, ga4Totals } from '../lib/google'
import { PageHead, DateBar, ConnectFirst } from '../components/ui.jsx'

// Transparent rules over the loaded period — no AI model involved.
function buildFindings(now, prev) {
  const f = []
  const clicksCh = pctChange(now.clicks, prev.clicks)
  if (clicksCh !== null && clicksCh <= -15) f.push({ s: 'warn', t: 'Search clicks are down', d: `Clicks fell ${Math.abs(clicksCh).toFixed(0)}% vs the previous period. Check rankings and recently de-indexed pages.` })
  if (clicksCh !== null && clicksCh >= 15) f.push({ s: 'good', t: 'Search clicks are up', d: `Clicks rose ${clicksCh.toFixed(0)}% vs the previous period. Look at which queries and pages drove it.` })
  if (now.impressions > 500 && now.ctr != null && now.ctr < 0.01) f.push({ s: 'info', t: 'Low click-through rate', d: `CTR is ${(now.ctr * 100).toFixed(2)}% on ${Math.round(now.impressions).toLocaleString()} impressions. Titles and meta descriptions may need work.` })
  const posCh = now.position != null && prev.position != null ? now.position - prev.position : null
  if (posCh !== null && posCh >= 2) f.push({ s: 'warn', t: 'Average position dropped', d: `Average position worsened by ${posCh.toFixed(1)}. Review pages that lost ranking.` })
  if (posCh !== null && posCh <= -2) f.push({ s: 'good', t: 'Average position improved', d: `Average position improved by ${Math.abs(posCh).toFixed(1)}.` })
  if (now.engagementRate != null && now.engagementRate < 0.4) f.push({ s: 'info', t: 'Engagement rate is low', d: `Only ${(now.engagementRate * 100).toFixed(0)}% of sessions were engaged. Landing-page relevance or speed may be a factor.` })
  const sessCh = pctChange(now.sessions, prev.sessions)
  if (sessCh !== null && sessCh <= -20) f.push({ s: 'warn', t: 'Sessions are falling', d: `Sessions dropped ${Math.abs(sessCh).toFixed(0)}% vs the previous period.` })
  if (now.keyEvents === 0 && now.sessions > 100) f.push({ s: 'info', t: 'No key events recorded', d: `${Math.round(now.sessions).toLocaleString()} sessions but zero key events — check your lead-event mapping.` })
  return f
}

export default function Insights() {
  const { current } = useBrands()
  const { conn, loading, reload } = useConnection(current, 'google')
  const { range } = useDates()
  const [findings, setFindings] = useState(null)
  const cfg = conn?.config || {}

  useEffect(() => {
    if (!cfg.gsc_site || !cfg.ga4_property) return
    setFindings(null)
    const prior = precedingRange(range)
    Promise.allSettled([
      gscTotals(current.id, cfg.gsc_site, range.startDate, range.endDate),
      ga4Totals(current.id, cfg.ga4_property, range.startDate, range.endDate),
      gscTotals(current.id, cfg.gsc_site, prior.startDate, prior.endDate),
      ga4Totals(current.id, cfg.ga4_property, prior.startDate, prior.endDate),
    ]).then((r) => {
      const v = (i) => (r[i].status === 'fulfilled' ? r[i].value : {})
      setFindings(buildFindings({ ...v(0), ...v(1) }, { ...v(2), ...v(3) }))
    })
  }, [cfg.gsc_site, cfg.ga4_property, current?.id, range])

  if (!current) return <div className="card empty"><h3>No brand selected</h3><p>Pick or add a brand first.</p></div>
  if (loading) return <div className="muted">Loading…</div>
  if (!conn || conn.status !== 'connected') return <ConnectFirst brand={current} what="insights" />
  if (!cfg.gsc_site || !cfg.ga4_property) return <SetupPicker brand={current} onSaved={reload} />

  return (
    <div>
      <PageHead title="Insights & alerts" sub={`${current.name} · ${ddmmmyy(range.startDate)} – ${ddmmmyy(range.endDate)}`} />
      <DateBar />
      <p className="muted" style={{ marginTop: 10 }}>Rule-based findings from the loaded data — transparent checks, not AI-generated analysis.</p>

      {findings === null ? <div className="muted">Analysing…</div> : findings.length === 0 ? (
        <div className="card hint">No notable findings this period. Everything looks steady vs the previous period.</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {findings.map((f, i) => (
            <div className={'card finding ' + f.s} key={i}>
              <div className="finding-top"><span className={'tag ' + (f.s === 'good' ? 'ok' : f.s === 'warn' ? 'bad' : '')}>{f.s === 'good' ? 'Good' : f.s === 'warn' ? 'Attention' : 'Note'}</span><b>{f.t}</b></div>
              <p>{f.d}</p>
            </div>
          ))}
        </div>
      )}
      <div className="card" style={{ marginTop: 16 }}>
        <div className="drawer-head"><h3>AI marketing assistant</h3><span className="pill off">Not configured</span></div>
        <p className="muted">A model-backed assistant, proactive email/WhatsApp alerts and forecasting need approved API integrations — a later add-on.</p>
      </div>
    </div>
  )
}
