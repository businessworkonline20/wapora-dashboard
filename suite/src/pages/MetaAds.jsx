import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useBrands } from '../lib/brand.jsx'
import { useConnection } from '../lib/hooks'
import { useDates } from '../lib/dates.jsx'
import { startConnect, saveConnectionConfig } from '../lib/data'
import { metaInsights } from '../lib/meta'
import { ddmmmyy } from '../lib/google'
import { PageHead, Metric, Table, DateBar, int, pct } from '../components/ui.jsx'

const money = (n, c) => (n == null || isNaN(n) ? '--' : (c ? c + ' ' : '') + Math.round(n).toLocaleString())

export default function MetaAds() {
  const { current } = useBrands()
  const { conn, loading, reload } = useConnection(current, 'meta')
  const { range } = useDates()
  const [err, setErr] = useState('')
  const [rows, setRows] = useState(null)
  const [acctTotal, setAcctTotal] = useState(null)
  const cfg = conn?.config || {}
  const accounts = cfg.accounts || []
  const selected = cfg.selected_account || accounts[0]?.id || null
  const acct = accounts.find((a) => a.id === selected)
  const currency = acct?.currency || ''

  useEffect(() => {
    if (!current || conn?.status !== 'connected' || !selected) return
    setRows(null); setAcctTotal(null)
    metaInsights(current.id, selected, range.startDate, range.endDate, 'campaign').then(setRows).catch((e) => { setRows([]); setErr(e.message) })
    metaInsights(current.id, selected, range.startDate, range.endDate, 'account').then((r) => setAcctTotal(r[0] || null)).catch(() => {})
  }, [current?.id, conn?.status, selected, range])

  const totals = useMemo(() => {
    const t = (rows || []).reduce((a, r) => ({ spend: a.spend + r.spend, impressions: a.impressions + r.impressions, clicks: a.clicks + r.clicks, results: a.results + r.results }), { spend: 0, impressions: 0, clicks: 0, results: 0 })
    t.ctr = t.impressions ? (t.clicks / t.impressions) * 100 : 0
    t.cpc = t.clicks ? t.spend / t.clicks : 0
    t.cpl = t.results ? t.spend / t.results : 0
    return t
  }, [rows])

  if (!current) return <div className="card empty"><h3>No brand selected</h3><p>Pick or add a brand first.</p></div>
  if (loading) return <div className="muted">Loading…</div>

  // Not connected: show connect flow
  if (!conn || conn.status !== 'connected') {
    const connect = async () => { setErr(''); const r = await startConnect('meta', current.id); if (r?.error) setErr(r.error) }
    return (
      <div>
        <PageHead title="Meta Ads" sub={`${current.name} · Facebook & Instagram ads reporting`} />
        <div className="card">
          <p>Connect this brand's Meta ad account to pull live spend and results (read-only).</p>
          <button className="primary" style={{ marginTop: 12 }} onClick={connect}>Connect Meta Ads</button>
          {err && <p className="banner err" style={{ marginTop: 12 }}>{err}</p>}
          <ul className="bullets" style={{ marginTop: 14 }}>
            <li>You'll grant <b>ads_read</b> on your ad account through the Wapora Meta app</li>
            <li>The app needs <b>ads_read</b> approved in Meta app review before non-admin accounts work</li>
            <li>Reporting only: spend, impressions, reach, clicks, CTR, CPC, results</li>
          </ul>
        </div>
        <div className="card hint" style={{ marginTop: 16 }}>
          Prefer not to connect? Import Meta spend through <Link className="link" to="/integrations">Imports → Other paid</Link>.
        </div>
      </div>
    )
  }

  // Connected but no ad accounts found
  if (!accounts.length) {
    return (
      <div>
        <PageHead title="Meta Ads" sub={`${current.name} · connected`} />
        <div className="card hint">Connected, but no ad accounts were visible to this login. Make sure the account you authorised has access to the ad account, then reconnect on <Link className="link" to="/connections">Connections</Link>.</div>
      </div>
    )
  }

  const pickAccount = async (id) => { await saveConnectionConfig(current.id, 'meta', { ...cfg, selected_account: id }); reload() }

  return (
    <div>
      <PageHead title="Meta Ads" sub={`${current.name} · ${ddmmmyy(range.startDate)} – ${ddmmmyy(range.endDate)}`} />
      <div className="kv-row" style={{ marginBottom: 12, flexWrap: 'wrap' }}>
        <select className="input" value={selected || ''} onChange={(e) => pickAccount(e.target.value)} style={{ maxWidth: 320 }}>
          {accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.account_id}){a.currency ? ' · ' + a.currency : ''}</option>)}
        </select>
      </div>
      <DateBar />
      {err && <p className="banner err" style={{ marginBottom: 12 }}>{err}</p>}

      <div className="metric-row">
        <Metric src="Meta" n={money(totals.spend, currency)} l="Spend" />
        <Metric src="Meta" n={int(acctTotal?.reach)} l="Reach (account)" />
        <Metric src="Meta" n={int(totals.impressions)} l="Impressions" />
        <Metric src="Meta" n={int(totals.clicks)} l="Clicks" />
        <Metric src="Meta" n={int(totals.results)} l="Results" />
        <Metric src="Meta" n={money(totals.cpl, currency)} l="Cost / result" />
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="drawer-head"><h3>Campaigns</h3></div>
        {rows === null ? <div className="muted">Loading campaigns…</div> : (
          <Table head={['Campaign', 'Spend', 'Impr.', 'Reach', 'Clicks', 'CTR', 'CPC', 'Results']}
            rows={rows.map((r) => [r.campaign, money(r.spend, currency), int(r.impressions), int(r.reach), int(r.clicks), pct(r.ctr / 100), money(r.cpc, currency), int(r.results)])}
            empty="No spend in this period for the selected account." />
        )}
      </div>
      <p className="muted">Reach is de-duplicated people, so the account figure is shown separately and campaign reach is never summed. Results count lead, purchase, registration and contact actions.</p>
    </div>
  )
}
