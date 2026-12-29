import { useEffect, useState } from 'react'
import { useBrands } from '../lib/brand.jsx'
import { listConnections, PROVIDERS } from '../lib/data'

// One unified Connections page (no separate "Integrations"). Each provider is a
// card; "Connect" will kick off that provider's OAuth via /api (wired next).
export default function Connections() {
  const { current } = useBrands()
  const [conns, setConns] = useState([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!current) return
    setLoading(true)
    listConnections(current.id).then(({ data }) => { setConns(data); setLoading(false) })
  }, [current])

  if (!current) return <div className="card empty"><h3>No brand selected</h3><p>Add or pick a brand first.</p></div>

  const byProvider = Object.fromEntries(conns.map((c) => [c.provider, c]))

  return (
    <div>
      <div className="pagehead">
        <h2>Connections</h2>
        <p>Connect {current.name}'s accounts. Each brand connects its own.</p>
      </div>
      <div className="conn-grid">
        {PROVIDERS.map((p) => {
          const c = byProvider[p.id]
          const connected = c && c.status === 'connected'
          return (
            <div className={'conn-card' + (connected ? ' on' : '')} key={p.id}>
              <div className="conn-top">
                <b>{p.label}</b>
                <span className={'pill ' + (connected ? 'ok' : 'off')}>{connected ? 'Connected' : 'Not connected'}</span>
              </div>
              <p className="note">{p.note}</p>
              {connected && c.account_label && <p className="acct">{c.account_label}</p>}
              <button className={connected ? 'ghost' : 'primary'} disabled title="OAuth wiring in progress">
                {connected ? 'Manage' : 'Connect'}
              </button>
            </div>
          )
        })}
      </div>
      {loading && <div className="muted">Loading…</div>}
    </div>
  )
}
