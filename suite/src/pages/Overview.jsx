import { useState } from 'react'
import { useBrands } from '../lib/brand.jsx'

// Every metric is a button that opens its own detail panel. Numbers show "--"
// until the brand's accounts are connected (a new brand starts empty).
const METRICS = [
  { key: 'sessions', label: 'Website sessions', src: 'GA4', detail: 'Sessions by day, channel and landing page. Connect Google Analytics to populate.' },
  { key: 'events', label: 'Key events', src: 'GA4', detail: 'Tracked conversions and key events, split by source. Connect Google Analytics.' },
  { key: 'search', label: 'Search clicks', src: 'Search Console', detail: 'Clicks, impressions, CTR and top queries. Connect Google Search Console.' },
  { key: 'leads', label: 'Leads', src: 'CRM', detail: 'Leads matched from website and ads. Connect your lead source.' },
]

export default function Overview() {
  const { current, loading } = useBrands()
  const [open, setOpen] = useState(null)

  if (loading) return <div className="card">Loading brands…</div>
  if (!current) return (
    <div className="card empty">
      <h3>No brand yet</h3>
      <p>Add a brand from the switcher above to begin. A new brand starts empty until you connect its accounts.</p>
    </div>
  )

  const active = METRICS.find((m) => m.key === open)

  return (
    <div>
      <div className="pagehead">
        <span className="eyebrow">Overview</span>
        <h2>{current.name}</h2>
        <p>{current.website || 'No website set'} · last 7 days</p>
      </div>

      <div className="metric-row">
        {METRICS.map((m) => (
          <button key={m.key} className={'metric' + (open === m.key ? ' sel' : '')} onClick={() => setOpen(open === m.key ? null : m.key)}>
            <span className="metric-src">{m.src}</span>
            <span className="metric-n">--</span>
            <span className="metric-l">{m.label}</span>
            <span className="metric-go">View →</span>
          </button>
        ))}
      </div>

      {active && (
        <div className="drawer">
          <div className="drawer-head">
            <div><span className="eyebrow">{active.src}</span><h3>{active.label}</h3></div>
            <button className="x" onClick={() => setOpen(null)}>✕</button>
          </div>
          <p className="muted">{active.detail}</p>
          <div className="drawer-empty">No data yet — connect {active.src} for {current.name} on the Connections page.</div>
        </div>
      )}

      {!active && (
        <div className="card hint">Tap any metric to drill in. Connect this brand's accounts on <b>Connections</b> to fill them.</div>
      )}
    </div>
  )
}
