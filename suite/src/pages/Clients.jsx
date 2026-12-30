import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { listClientsDetail, deleteBrand, deleteClient } from '../lib/data'
import { PageHead, Metric, int } from '../components/ui.jsx'

const PROVIDER_LABEL = { google: 'Google', instagram: 'Instagram', meta: 'Meta', youtube: 'YouTube', linkedin: 'LinkedIn' }

export default function Clients() {
  const [data, setData] = useState(null)
  const [err, setErr] = useState('')
  const [focus, setFocus] = useState('all') // all | brands | agents | active
  const [openId, setOpenId] = useState(null)
  const listRef = useRef(null)

  useEffect(() => {
    listClientsDetail().then(({ clients, totals, error }) => {
      if (error) setErr('Could not load oversight data.')
      setData({ clients, totals })
    })
  }, [])

  const t = data?.totals
  const clients = data?.clients || []

  const shown = useMemo(() => {
    if (focus === 'active') return clients.filter((c) => c.activeNow > 0)
    if (focus === 'brands') return clients.filter((c) => c.brands.length > 0)
    if (focus === 'agents') return clients.filter((c) => c.agents > 0)
    return clients
  }, [clients, focus])

  function pick(f) { setFocus(f); listRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }

  async function removeBrand(b) {
    if (!window.confirm(`Delete brand "${b.name}"? This removes its connections and data. This cannot be undone.`)) return
    const { error } = await deleteBrand(b.id)
    if (error) alert('Could not delete the brand.'); else location.reload()
  }
  async function removeClient(c) {
    if (!window.confirm(`Delete client "${c.name}" and ALL its brands and data? This cannot be undone.`)) return
    const { error } = await deleteClient(c.id)
    if (error) alert('Could not delete the client.'); else location.reload()
  }

  return (
    <div>
      <PageHead title="Clients" sub="Everyone on the platform, at a glance. You see all of it; clients see only their own." />
      {err && <div className="banner err">{err}</div>}

      <div className="metric-row">
        <Metric n={t ? int(t.clients) : '--'} l="Clients" on={focus === 'all'} onClick={() => pick('all')} />
        <Metric n={t ? int(t.brands) : '--'} l="Brands" on={focus === 'brands'} onClick={() => pick('brands')} />
        <Metric n={t ? int(t.agents) : '--'} l="Agent accounts" on={focus === 'agents'} onClick={() => pick('agents')} />
        <Metric n={t ? int(t.activeNow) : '--'} l="Active now" on={focus === 'active'} onClick={() => pick('active')} />
      </div>

      <div className="card" ref={listRef} style={{ marginTop: 18 }}>
        <div className="drawer-head">
          <h3>{focus === 'active' ? 'Active now' : focus === 'brands' ? 'Clients with brands' : focus === 'agents' ? 'Client accounts' : 'All clients'}</h3>
          {focus !== 'all' && <button className="mini" onClick={() => setFocus('all')}>Show all</button>}
        </div>
        {!data ? <div className="muted">Loading…</div> : shown.length === 0 ? <div className="drawer-empty">No clients to show.</div> : (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th className="l">Client</th><th className="r">Brands</th><th className="r">Agents</th><th className="r">Active</th></tr></thead>
              <tbody>
                {shown.map((c) => (
                  <Fragment key={c.id}>
                    <tr className="click" onClick={() => setOpenId(openId === c.id ? null : c.id)}>
                      <td className="l">{c.name}{c.isAdmin && <span className="pill off" style={{ marginLeft: 8 }}>You</span>}</td>
                      <td className="r">{int(c.brands.length)}</td>
                      <td className="r">{int(c.agents)}</td>
                      <td className="r">{c.activeNow > 0 ? <span className="pill ok">{c.activeNow}</span> : '0'}</td>
                    </tr>
                    {openId === c.id && (
                      <tr><td colSpan={4} className="l">
                        {c.brands.length === 0 ? <div className="drawer-empty">No brands yet.</div> : (
                          <div className="brand-list">
                            {c.brands.map((b) => (
                              <div className="brand-row" key={b.id}>
                                <b>{b.name}</b>
                                <span className="conn-pills">
                                  {b.connections.length === 0
                                    ? <span className="pill off">Nothing connected</span>
                                    : b.connections.map((cn) => <span className="pill ok" key={cn.provider}>{PROVIDER_LABEL[cn.provider] || cn.provider}</span>)}
                                  <button className="mini danger" onClick={() => removeBrand(b)}>Delete</button>
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                        {!c.isAdmin && <button className="ghost danger" style={{ marginTop: 10 }} onClick={() => removeClient(c)}>Delete client "{c.name}"</button>}
                      </td></tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <p className="muted">Tap a client to see their brands and what each has connected. "Active now" counts users active in the last 5 minutes.</p>
    </div>
  )
}
