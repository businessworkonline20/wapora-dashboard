// Shared UI used across every module. Keeps formatting and the clickable-card /
// table / chart behaviour consistent, per the spec's universal card contract.
import { useState } from 'react'
import { ddmmmyy } from '../lib/google'
import { useDates } from '../lib/dates'

// number formatting — dash for unavailable, keep a real measured zero
export const dash = (v) => (v === null || v === undefined || Number.isNaN(v) ? '--' : v)
export const int = (v) => (v === null || v === undefined ? '--' : Math.round(v).toLocaleString())
export const pct = (v) => (v === null || v === undefined ? '--' : (v * 100).toFixed(2) + '%')
export const pos = (v) => (v === null || v === undefined ? '--' : v.toFixed(1))
export const secs = (v) => {
  if (v === null || v === undefined) return '--'
  const s = Math.round(v); return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`
}

export function PageHead({ title, sub }) {
  return <div className="pagehead"><h2>{title}</h2>{sub && <p>{sub}</p>}</div>
}

export function Metric({ src, n, l, on, onClick }) {
  return (
    <button className={'metric' + (on ? ' sel' : '')} onClick={onClick} disabled={!onClick}>
      {src && <span className="metric-src">{src}</span>}
      <span className="metric-n">{n}</span>
      <span className="metric-l">{l}</span>
      {onClick && <span className="metric-go">View detail →</span>}
    </button>
  )
}

export function Table({ head, rows, empty, onRow }) {
  if (!rows || rows.length === 0) return <div className="drawer-empty">{empty || 'No data for this range.'}</div>
  return (
    <div className="tbl-wrap">
      <table className="tbl">
        <thead><tr>{head.map((h, i) => <th key={i} className={i === 0 ? 'l' : 'r'}>{h}</th>)}</tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className={onRow ? 'click' : ''} onClick={onRow ? () => onRow(i) : undefined}>
              {r.map((c, j) => <td key={j} className={j === 0 ? 'l' : 'r'} title={j === 0 ? String(c) : undefined}>{c}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// Simple bar chart with values printed above the bars (spec: no hover-only values).
export function Chart({ rows, metric, label }) {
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

const PRESETS = [{ d: 7, l: 'Last 7 days' }, { d: 28, l: 'Last 28 days' }, { d: 90, l: 'Last 90 days' }]
// Self-contained: reads the shared reporting range. Changing it here updates every module.
export function DateBar() {
  const { preset, range, applyPreset, applyCustom } = useDates()
  const [custom, setCustom] = useState({ from: range.startDate, to: range.endDate })
  return (
    <div className="daterow">
      {PRESETS.map((p) => (
        <button key={p.d} className={'chip' + (preset === p.d ? ' on' : '')} onClick={() => applyPreset(p.d)}>{p.l}</button>
      ))}
      <span className="custom">
        <input type="date" value={custom.from} max={custom.to} onChange={(e) => setCustom({ ...custom, from: e.target.value })} />
        <input type="date" value={custom.to} min={custom.from} onChange={(e) => setCustom({ ...custom, to: e.target.value })} />
        <button className={'chip' + (preset === 0 ? ' on' : '')} onClick={() => applyCustom(custom.from, custom.to)}>Apply</button>
      </span>
    </div>
  )
}

// Standard guard for a page that needs a brand connected to Google with a chosen property/site.
export function ConnectFirst({ brand, what = 'analytics' }) {
  return (
    <div className="card empty">
      <h3>Connect Google first</h3>
      <p>{brand?.name} needs Google connected before {what} can load.</p>
      <a className="primary" href="/connections" style={{ marginTop: 14, display: 'inline-block' }}>Go to Connections</a>
    </div>
  )
}
