import { useEffect, useState } from 'react'
import { useBrands } from '../lib/brand.jsx'
import { listConnections, startConnect, disconnect, PROVIDERS } from '../lib/data'

// One unified Connections page (no separate "Integrations"). Each provider is a
// card; "Connect" starts that provider's OAuth for the current brand.
export default function Connections() {
  const { current } = useBrands()
  const [conns, setConns] = useState([])
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState('')
  const [msg, setMsg] = useState(null)

  function load(brandId) {
    setLoading(true)
    listConnections(brandId).then(({ data }) => { setConns(data); setLoading(false) })
  }

  useEffect(() => { if (current) load(current.id) }, [current])

  // Surface the result of a returning OAuth redirect (?oauth=success / ?ig=error).
  useEffect(() => {
    const q = new URLSearchParams(window.location.search)
    const ok = q.get('oauth') || q.get('ig') || q.get('meta') || q.get('facebook')
    if (!ok) return
    const which = q.get('oauth') ? 'Google' : q.get('meta') ? 'Meta Ads' : q.get('facebook') ? 'Facebook' : 'Instagram'
    setMsg(ok === 'success' ? { type: 'ok', text: `${which} connected.` } : { type: 'err', text: `${which} connection failed. Try again.` })
    // clean the URL so a refresh doesn't repeat the toast
    window.history.replaceState({}, '', window.location.pathname)
    if (current) load(current.id)
  }, [current])

  if (!current) return <div className="card empty"><h3>No brand selected</h3><p>Add or pick a brand first.</p></div>

  const byProvider = Object.fromEntries(conns.map((c) => [c.provider, c]))

  async function onConnect(p) {
    setMsg(null); setBusy(p.id)
    const { error } = await startConnect(p.id, current.id)
    if (error) { setMsg({ type: 'err', text: error }); setBusy('') }
    // on success the browser redirects away, so no need to clear busy
  }

  async function onDisconnect(p) {
    setBusy(p.id)
    const { error } = await disconnect(p.id, current.id)
    setBusy('')
    if (error) setMsg({ type: 'err', text: 'Could not disconnect. Try again.' })
    else { setMsg({ type: 'ok', text: `${p.label} disconnected.` }); load(current.id) }
  }

  return (
    <div>
      <div className="pagehead">
        <h2>Connections</h2>
        <p>Connect {current.name}'s accounts. Each brand connects its own.</p>
      </div>

      {msg && <div className={'banner ' + (msg.type === 'ok' ? 'ok' : 'err')}>{msg.text}</div>}

      <div className="conn-grid">
        {PROVIDERS.map((p) => {
          const c = byProvider[p.id]
          const connected = c && c.status === 'connected'
          const working = busy === p.id
          return (
            <div className={'conn-card' + (connected ? ' on' : '')} key={p.id}>
              <div className="conn-top">
                <b>{p.label}</b>
                <span className={'pill ' + (connected ? 'ok' : 'off')}>{connected ? 'Connected' : p.live ? 'Not connected' : 'Soon'}</span>
              </div>
              <p className="note">{p.note}</p>
              {connected && c.account_label && <p className="acct">{c.account_label}</p>}
              {connected ? (
                <button className="ghost" disabled={working} onClick={() => onDisconnect(p)}>
                  {working ? 'Working…' : 'Disconnect'}
                </button>
              ) : (
                <button className="primary" disabled={!p.live || working} onClick={() => onConnect(p)}
                        title={p.live ? '' : 'Coming soon'}>
                  {working ? 'Opening…' : p.live ? 'Connect' : 'Coming soon'}
                </button>
              )}
            </div>
          )
        })}
      </div>
      {loading && <div className="muted">Loading…</div>}
    </div>
  )
}
