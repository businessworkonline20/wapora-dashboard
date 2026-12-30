import { useEffect, useState } from 'react'
import { useBrands } from '../lib/brand.jsx'
import { useConnection } from '../lib/hooks'
import { saveConnectionConfig } from '../lib/data'
import { defaultRange, ga4EventNames } from '../lib/google'
import { PageHead, Table, ConnectFirst, int } from '../components/ui.jsx'

export default function LeadMapping() {
  const { current } = useBrands()
  const { conn, loading, reload } = useConnection(current, 'google')
  const [events, setEvents] = useState(null)
  const [picked, setPicked] = useState([])
  const [err, setErr] = useState('')
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState(null)

  const prop = conn?.config?.ga4_property
  const mapped = conn?.config?.lead_events || []

  useEffect(() => { setPicked(mapped) }, [conn?.id])
  useEffect(() => {
    if (!prop) return
    const r = defaultRange(28)
    ga4EventNames(current.id, prop, r.startDate, r.endDate).then(setEvents).catch((e) => { setEvents([]); setErr(e.message) })
  }, [prop, current?.id])

  if (!current) return <div className="card empty"><h3>No brand selected</h3><p>Pick or add a brand first.</p></div>
  if (loading) return <div className="muted">Loading…</div>
  if (!conn || conn.status !== 'connected' || !prop) return <ConnectFirst brand={current} what="lead mapping" />

  function toggle(ev) { setPicked((p) => (p.includes(ev) ? p.filter((x) => x !== ev) : [...p, ev])) }
  async function save() {
    setSaving(true); setMsg(null)
    const { error } = await saveConnectionConfig(current.id, 'google', { lead_events: picked })
    setSaving(false)
    if (error) setMsg({ type: 'err', text: 'Could not save.' })
    else { setMsg({ type: 'ok', text: 'Lead events saved.' }); reload() }
  }

  return (
    <div>
      <PageHead title="Lead mapping" sub={`${current.name} · which GA4 events count as leads`} />
      <p className="muted" style={{ marginTop: -8, marginBottom: 14 }}>
        A lead is a confirmed form submit (demo/contact), not a page view or click. Tick the GA4 events that are real lead submissions; those get counted as leads across the suite.
      </p>
      {msg && <div className={'banner ' + (msg.type === 'ok' ? 'ok' : 'err')}>{msg.text}</div>}
      {err && <div className="banner err">{err}</div>}

      <div className="card">
        <div className="drawer-head"><h3>GA4 events (last 28 days)</h3><button className="primary" disabled={saving} onClick={save}>{saving ? 'Saving…' : 'Save mapping'}</button></div>
        {events === null ? <div className="muted">Loading events…</div> : events.length === 0 ? <div className="drawer-empty">No events found for this range.</div> : (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th className="l">Lead?</th><th className="l">Event name</th><th className="r">Count</th></tr></thead>
              <tbody>
                {events.map((e) => (
                  <tr key={e.event} className="click" onClick={() => toggle(e.event)}>
                    <td className="l"><input type="checkbox" readOnly checked={picked.includes(e.event)} /></td>
                    <td className="l">{e.event}</td>
                    <td className="r">{int(e.count)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {mapped.length > 0 && <p className="muted">Currently mapped: {mapped.join(', ')}</p>}
    </div>
  )
}
