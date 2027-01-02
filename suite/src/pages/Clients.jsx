import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import {
  listClientsDetail, deleteBrand, createBrand,
  createClientAccount, addAgent, resetAgentPassword, setClientStatus, removeAgent, deleteClientFull, magicLinkFor,
} from '../lib/data'
import { PageHead, Metric, int } from '../components/ui.jsx'

const PROVIDER_LABEL = { google: 'Google', instagram: 'Instagram', meta: 'Meta', facebook: 'Facebook', youtube: 'YouTube', linkedin: 'LinkedIn' }
const STATUSES = ['active', 'trial', 'paused', 'suspended']
const STATUS_PILL = { active: 'ok', trial: 'ok', paused: 'off', suspended: 'off' }

export default function Clients() {
  const [data, setData] = useState(null)
  const [err, setErr] = useState('')
  const [focus, setFocus] = useState('all') // all | brands | agents | active
  const [openId, setOpenId] = useState(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState(null) // { kind:'cred'|'ok'|'err', text, code? }
  const [showNew, setShowNew] = useState(false)
  const [nc, setNc] = useState({ name: '', website: '', status: 'active', agentName: '', agentEmail: '' })
  const [addP, setAddP] = useState({}) // per-workspace { name, email }
  const [addB, setAddB] = useState({}) // per-workspace { name, website }
  const listRef = useRef(null)

  async function reload() {
    const { clients, totals, error } = await listClientsDetail()
    if (error) setErr('Could not load oversight data.')
    setData({ clients, totals })
  }
  useEffect(() => { reload() }, [])

  const t = data?.totals
  const clients = data?.clients || []
  const shown = useMemo(() => {
    if (focus === 'active') return clients.filter((c) => c.activeNow > 0)
    if (focus === 'brands') return clients.filter((c) => c.brands.length > 0)
    if (focus === 'agents') return clients.filter((c) => c.agents > 0)
    return clients
  }, [clients, focus])

  function pick(f) { setFocus(f); listRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }
  function showCred(label, code) { setNote({ kind: 'cred', text: label, code }) }
  async function copy(text) { try { await navigator.clipboard.writeText(text) } catch { /* ignore */ } }

  async function doCreateClient() {
    if (!nc.name.trim() || !nc.agentEmail.trim()) { setNote({ kind: 'err', text: 'Client name and a first person email are required.' }); return }
    setBusy(true); setNote(null)
    const { data: r, error } = await createClientAccount({ name: nc.name.trim(), website: nc.website.trim(), status: nc.status, agentEmail: nc.agentEmail.trim(), agentName: nc.agentName.trim() })
    setBusy(false)
    if (error) { setNote({ kind: 'err', text: error }); return }
    setShowNew(false); setNc({ name: '', website: '', status: 'active', agentName: '', agentEmail: '' })
    showCred(`Client "${nc.name.trim()}" created with ${nc.agentEmail.trim()}. Temp password (send it to them):`, r.temp_password)
    reload()
  }
  async function doAddPerson(wsId) {
    const f = addP[wsId] || {}
    if (!f.email?.trim()) { setNote({ kind: 'err', text: 'Enter an email for the new person.' }); return }
    setBusy(true); setNote(null)
    const { data: r, error } = await addAgent({ workspaceId: wsId, email: f.email.trim(), fullName: (f.name || '').trim() })
    setBusy(false)
    if (error) { setNote({ kind: 'err', text: error }); return }
    setAddP((s) => ({ ...s, [wsId]: { name: '', email: '' } }))
    showCred(`${f.email.trim()} added. Temp password (send it to them):`, r.temp_password)
    reload()
  }
  async function doReset(p) {
    if (!window.confirm(`Reset password for ${p.email}? Their current password stops working.`)) return
    setBusy(true); setNote(null)
    const { data: r, error } = await resetAgentPassword(p.id)
    setBusy(false)
    if (error) { setNote({ kind: 'err', text: error }); return }
    showCred(`New temp password for ${p.email} (send it to them):`, r.temp_password)
  }
  async function doRemovePerson(p) {
    if (!window.confirm(`Remove ${p.email}'s login? This cannot be undone.`)) return
    setBusy(true); setNote(null)
    const { error } = await removeAgent(p.id)
    setBusy(false)
    if (error) { setNote({ kind: 'err', text: error }); return }
    setNote({ kind: 'ok', text: `${p.email} removed.` }); reload()
  }
  async function doLoginLink(p) {
    setBusy(true); setNote(null)
    const { data: r, error } = await magicLinkFor(p.email)
    setBusy(false)
    if (error) { setNote({ kind: 'err', text: error }); return }
    showCred(`One-time login link for ${p.email}:`, r.link)
  }
  async function doStatus(wsId, status) {
    setBusy(true); setNote(null)
    const { error } = await setClientStatus(wsId, status)
    setBusy(false)
    if (error) { setNote({ kind: 'err', text: error }); return }
    setNote({ kind: 'ok', text: `Status set to ${status}.` }); reload()
  }
  async function doAddBrand(wsId) {
    const f = addB[wsId] || {}
    if (!f.name?.trim()) { setNote({ kind: 'err', text: 'Enter a brand name.' }); return }
    setBusy(true); setNote(null)
    const { error } = await createBrand({ name: f.name.trim(), website: (f.website || '').trim(), workspace_id: wsId })
    setBusy(false)
    if (error) { setNote({ kind: 'err', text: 'Could not add the brand.' }); return }
    setAddB((s) => ({ ...s, [wsId]: { name: '', website: '' } }))
    setNote({ kind: 'ok', text: `Brand "${f.name.trim()}" added.` }); reload()
  }
  async function doRemoveBrand(b) {
    if (!window.confirm(`Delete brand "${b.name}"? This removes its connections and data. This cannot be undone.`)) return
    setBusy(true); setNote(null)
    const { error } = await deleteBrand(b.id)
    setBusy(false)
    if (error) { setNote({ kind: 'err', text: 'Could not delete the brand.' }); return }
    reload()
  }
  async function doDeleteClient(c) {
    if (!window.confirm(`Delete client "${c.name}" and ALL its people, brands and data? This cannot be undone.`)) return
    setBusy(true); setNote(null)
    const { error } = await deleteClientFull(c.id)
    setBusy(false)
    if (error) { setNote({ kind: 'err', text: error }); return }
    setOpenId(null); setNote({ kind: 'ok', text: `Client "${c.name}" deleted.` }); reload()
  }

  return (
    <div>
      <PageHead title="Clients" sub="Everyone on the platform. You see all of it; clients see only their own." />
      <div className="kv-row" style={{ justifyContent: 'flex-end', marginTop: -36, marginBottom: 12 }}>
        <button className="primary" onClick={() => { setShowNew((v) => !v); setNote(null) }}>{showNew ? 'Close' : '+ New client'}</button>
      </div>
      {err && <div className="banner err">{err}</div>}

      {note && (
        <div className={'banner ' + (note.kind === 'err' ? 'err' : 'ok')} style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <span>{note.text}</span>
          {note.code && <code style={{ background: 'rgba(0,0,0,.25)', padding: '2px 8px', borderRadius: 6, wordBreak: 'break-all' }}>{note.code}</code>}
          {note.code && <button className="mini" onClick={() => copy(note.code)}>Copy</button>}
          <button className="mini" onClick={() => setNote(null)} style={{ marginLeft: 'auto' }}>Dismiss</button>
        </div>
      )}

      {showNew && (
        <div className="card" style={{ marginBottom: 14 }}>
          <div className="drawer-head"><h3>New client</h3></div>
          <div className="form-grid">
            <label className="fld"><span>Client name</span><input value={nc.name} onChange={(e) => setNc({ ...nc, name: e.target.value })} placeholder="Acme Retail" /></label>
            <label className="fld"><span>Website (optional)</span><input value={nc.website} onChange={(e) => setNc({ ...nc, website: e.target.value })} placeholder="https://acme.com" /></label>
            <label className="fld"><span>Status</span>
              <select value={nc.status} onChange={(e) => setNc({ ...nc, status: e.target.value })}>{STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}</select>
            </label>
          </div>
          <div className="form-grid" style={{ marginTop: 6 }}>
            <label className="fld"><span>First person — name</span><input value={nc.agentName} onChange={(e) => setNc({ ...nc, agentName: e.target.value })} placeholder="Jordan Lee" /></label>
            <label className="fld"><span>First person — email</span><input type="email" value={nc.agentEmail} onChange={(e) => setNc({ ...nc, agentEmail: e.target.value })} placeholder="jordan@acme.com" /></label>
          </div>
          <button className="primary" style={{ marginTop: 14 }} disabled={busy} onClick={doCreateClient}>{busy ? 'Creating…' : 'Create client'}</button>
          <p className="muted" style={{ marginTop: 10 }}>This creates the client workspace and their first login. You'll get a one-time temp password to pass on; they set their own on first sign-in.</p>
        </div>
      )}

      <div className="metric-row">
        <Metric n={t ? int(t.clients) : '--'} l="Clients" on={focus === 'all'} onClick={() => pick('all')} />
        <Metric n={t ? int(t.brands) : '--'} l="Brands" on={focus === 'brands'} onClick={() => pick('brands')} />
        <Metric n={t ? int(t.agents) : '--'} l="People" on={focus === 'agents'} onClick={() => pick('agents')} />
        <Metric n={t ? int(t.activeNow) : '--'} l="Active now" on={focus === 'active'} onClick={() => pick('active')} />
      </div>

      <div className="card" ref={listRef} style={{ marginTop: 18 }}>
        <div className="drawer-head">
          <h3>{focus === 'active' ? 'Active now' : focus === 'brands' ? 'Clients with brands' : focus === 'agents' ? 'Clients with people' : 'All clients'}</h3>
          {focus !== 'all' && <button className="mini" onClick={() => setFocus('all')}>Show all</button>}
        </div>
        {!data ? <div className="muted">Loading…</div> : shown.length === 0 ? <div className="drawer-empty">No clients to show.</div> : (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th className="l">Client</th><th className="r">Status</th><th className="r">Brands</th><th className="r">People</th><th className="r">Active</th></tr></thead>
              <tbody>
                {shown.map((c) => (
                  <Fragment key={c.id}>
                    <tr className="click" onClick={() => setOpenId(openId === c.id ? null : c.id)}>
                      <td className="l">{c.name}{c.isAdmin && <span className="pill off" style={{ marginLeft: 8 }}>You</span>}</td>
                      <td className="r">{c.isAdmin ? '--' : <span className={'pill ' + (STATUS_PILL[c.status] || 'off')}>{c.status}</span>}</td>
                      <td className="r">{int(c.brands.length)}</td>
                      <td className="r">{int(c.agents)}</td>
                      <td className="r">{c.activeNow > 0 ? <span className="pill ok">{c.activeNow}</span> : '0'}</td>
                    </tr>
                    {openId === c.id && (
                      <tr><td colSpan={5} className="l">
                        {/* Status control */}
                        {!c.isAdmin && (
                          <div className="kv-row" style={{ gap: 8, margin: '4px 0 12px', alignItems: 'center' }}>
                            <span className="muted">Status</span>
                            <select value={c.status} disabled={busy} onChange={(e) => doStatus(c.id, e.target.value)}>
                              {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                            </select>
                            <span className="muted" style={{ fontSize: 12 }}>Paused/suspended clients can sign in but see no data.</span>
                          </div>
                        )}

                        {/* People */}
                        <div className="sub-h">People</div>
                        {(!c.people || c.people.length === 0) ? <div className="drawer-empty">No people yet.</div> : (
                          <div className="brand-list">
                            {c.people.map((p) => (
                              <div className="brand-row" key={p.id}>
                                <div className="brand-row-main">
                                  <b>{p.full_name || p.email}</b>
                                  <span className="muted brand-row-sub">{p.email}{p.must_change_password ? ' · must set password' : ''}</span>
                                </div>
                                <span className="conn-pills">
                                  <button className="mini" disabled={busy} onClick={() => doLoginLink(p)}>Login link</button>
                                  <button className="mini" disabled={busy} onClick={() => doReset(p)}>Reset password</button>
                                  <button className="mini danger" disabled={busy} onClick={() => doRemovePerson(p)}>Remove</button>
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                        {!c.isAdmin && (
                          <div className="admin-add">
                            <input placeholder="name (optional)" value={addP[c.id]?.name || ''} onChange={(e) => setAddP((s) => ({ ...s, [c.id]: { ...s[c.id], name: e.target.value } }))} />
                            <input type="email" placeholder="email" value={addP[c.id]?.email || ''} onChange={(e) => setAddP((s) => ({ ...s, [c.id]: { ...s[c.id], email: e.target.value } }))} />
                            <button className="mini" disabled={busy} onClick={() => doAddPerson(c.id)}>Add person</button>
                          </div>
                        )}

                        {/* Brands */}
                        <div className="sub-h" style={{ marginTop: 16 }}>Brands</div>
                        {c.brands.length === 0 ? <div className="drawer-empty">No brands yet.</div> : (
                          <div className="brand-list">
                            {c.brands.map((b) => (
                              <div className="brand-row" key={b.id}>
                                <div className="brand-row-main">
                                  <b>{b.name}</b>
                                </div>
                                <span className="conn-pills">
                                  {b.connections.length === 0
                                    ? <span className="pill off">Nothing connected</span>
                                    : b.connections.map((cn) => <span className="pill ok" key={cn.provider}>{PROVIDER_LABEL[cn.provider] || cn.provider}</span>)}
                                  <button className="mini danger" disabled={busy} onClick={() => doRemoveBrand(b)}>Delete</button>
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                        <div className="admin-add">
                          <input placeholder="brand name" value={addB[c.id]?.name || ''} onChange={(e) => setAddB((s) => ({ ...s, [c.id]: { ...s[c.id], name: e.target.value } }))} />
                          <input placeholder="website (optional)" value={addB[c.id]?.website || ''} onChange={(e) => setAddB((s) => ({ ...s, [c.id]: { ...s[c.id], website: e.target.value } }))} />
                          <button className="mini" disabled={busy} onClick={() => doAddBrand(c.id)}>Add brand</button>
                        </div>

                        {!c.isAdmin && <button className="ghost danger" style={{ marginTop: 16 }} disabled={busy} onClick={() => doDeleteClient(c)}>Delete client "{c.name}"</button>}
                      </td></tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <p className="muted">Tap a client to manage its people, brands and status. "Active now" counts people active in the last 5 minutes. Temp passwords and login links show once here — copy and send them; they aren't stored.</p>
    </div>
  )
}
