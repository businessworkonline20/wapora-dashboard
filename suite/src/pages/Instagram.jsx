import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useBrands } from '../lib/brand.jsx'
import { useConnection } from '../lib/hooks'
import { startConnect, saveConnectionConfig } from '../lib/data'
import { instagramReport, insightValue } from '../lib/instagram'
import { PageHead, Metric, int } from '../components/ui.jsx'

export default function Instagram() {
  const { current } = useBrands()
  const { conn, loading, reload } = useConnection(current, 'instagram')
  const [err, setErr] = useState('')
  const [data, setData] = useState(null)
  const [busy, setBusy] = useState(false)

  const cfg = conn?.config || {}
  const accounts = cfg.accounts || []
  const selected = cfg.selected || accounts[0]?.ig_id || cfg.user_id || null
  const acct = accounts.find((a) => a.ig_id === selected)
  const handle = acct?.username || cfg.username

  useEffect(() => {
    if (!current || conn?.status !== 'connected') return
    setData(null); setErr(''); setBusy(true)
    instagramReport(current.id, selected)
      .then((r) => { setData(r); if (r?.profile?.error || r?.insights?.error) setErr('Connected, but some Instagram metrics are not available yet (the account may need a few days of data or app review).') })
      .catch((e) => setErr(e.message))
      .finally(() => setBusy(false))
  }, [current?.id, conn?.status, selected])

  if (!current) return <div className="card empty"><h3>No brand selected</h3><p>Pick or add a brand first.</p></div>
  if (loading) return <div className="muted">Loading…</div>

  // Not connected: connect flow
  if (!conn || conn.status !== 'connected') {
    const connect = async () => { setErr(''); const r = await startConnect('instagram', current.id); if (r?.error) setErr(r.error) }
    return (
      <div>
        <PageHead title="Instagram" sub={`${current.name} · organic profile & reach`} />
        <div className="card">
          <p>Connect this brand's Instagram professional account to pull organic reach, profile views and engagement (read-only).</p>
          <button className="primary" style={{ marginTop: 12 }} onClick={connect}>Connect Instagram</button>
          {err && <p className="banner err" style={{ marginTop: 12 }}>{err}</p>}
          <ul className="bullets" style={{ marginTop: 14 }}>
            <li>Sign in through the Wapora Social app (Instagram business login)</li>
            <li>The Instagram account must be a <b>professional</b> (business or creator) account linked to a Facebook Page</li>
            <li>Reporting only: followers, reach, profile views, accounts engaged, interactions</li>
          </ul>
        </div>
      </div>
    )
  }

  const p = data?.profile || {}
  const reach = insightValue(data?.insights, 'reach')
  const views = insightValue(data?.insights, 'profile_views')
  const engaged = insightValue(data?.insights, 'accounts_engaged')
  const inter = insightValue(data?.insights, 'total_interactions')

  const pickAccount = async (id) => { await saveConnectionConfig(current.id, 'instagram', { ...cfg, selected: id }); reload() }

  return (
    <div>
      <PageHead title="Instagram" sub={`${current.name}${handle ? ' · @' + handle : ''} · organic (last 24h)`} />
      {accounts.length > 1 && (
        <div className="kv-row" style={{ marginBottom: 12, flexWrap: 'wrap' }}>
          <select className="input" value={selected || ''} onChange={(e) => pickAccount(e.target.value)} style={{ maxWidth: 320 }}>
            {accounts.map((a) => <option key={a.ig_id} value={a.ig_id}>@{a.username || a.ig_id}{a.page ? ' · ' + a.page : ''}</option>)}
          </select>
        </div>
      )}
      {err && <p className="banner err" style={{ marginBottom: 12 }}>{err}</p>}

      <h3 className="sech">Profile</h3>
      <div className="metric-row">
        <Metric src="Instagram" n={int(p.followers_count)} l="Followers" />
        <Metric src="Instagram" n={int(p.media_count)} l="Posts" />
        <Metric src="Instagram" n={int(p.follows_count)} l="Following" />
      </div>

      <h3 className="sech">Engagement <span className="muted" style={{ fontWeight: 400 }}>· last 24h</span></h3>
      <div className="metric-row">
        <Metric src="Instagram" n={busy ? '…' : int(reach)} l="Reach" />
        <Metric src="Instagram" n={busy ? '…' : int(views)} l="Profile views" />
        <Metric src="Instagram" n={busy ? '…' : int(engaged)} l="Accounts engaged" />
        <Metric src="Instagram" n={busy ? '…' : int(inter)} l="Total interactions" />
      </div>
      <p className="muted">Organic only. Instagram reports these daily-window metrics through the Graph API, so reach and engagement reflect the last 24 hours, not the shared date range. For Instagram ad spend, see <Link className="link" to="/meta-ads">Meta Ads</Link>.</p>
    </div>
  )
}
