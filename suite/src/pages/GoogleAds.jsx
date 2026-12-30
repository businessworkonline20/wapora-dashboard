import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useBrands } from '../lib/brand.jsx'
import { useConnection } from '../lib/hooks'
import { useDates } from '../lib/dates.jsx'
import { saveConnectionConfig } from '../lib/data'
import { googleAdsCustomers, googleAdsInsights } from '../lib/googleads'
import { ddmmmyy } from '../lib/google'
import { PageHead, Metric, Table, DateBar, ConnectFirst, int, pct } from '../components/ui.jsx'

const money = (n, c) => (n == null || isNaN(n) ? '--' : (c ? c + ' ' : '') + Math.round(n).toLocaleString())

export default function GoogleAds() {
  const { current } = useBrands()
  const { conn, loading, reload } = useConnection(current, 'google')
  const { range } = useDates()
  const [accounts, setAccounts] = useState(null)
  const [accErr, setAccErr] = useState('')
  const [rows, setRows] = useState(null)
  const [rowErr, setRowErr] = useState('')
  const cfg = conn?.config || {}
  const connected = conn && conn.status === 'connected'
  const selected = cfg.ads_customer || accounts?.[0]?.id || null
  const acct = (accounts || []).find((a) => a.id === selected)
  const currency = acct?.currency || ''

  useEffect(() => {
    if (!current || !connected) return
    setAccounts(null); setAccErr('')
    googleAdsCustomers(current.id).then(setAccounts).catch((e) => { setAccounts([]); setAccErr(e.message) })
  }, [current?.id, connected])

  useEffect(() => {
    if (!current || !connected || !selected) return
    setRows(null); setRowErr('')
    googleAdsInsights(current.id, selected, range.startDate, range.endDate).then(setRows).catch((e) => { setRows([]); setRowErr(e.message) })
  }, [current?.id, connected, selected, range])

  const totals = useMemo(() => {
    const t = (rows || []).reduce((a, r) => ({ cost: a.cost + r.cost, impressions: a.impressions + r.impressions, clicks: a.clicks + r.clicks, conversions: a.conversions + r.conversions, convValue: a.convValue + r.convValue }), { cost: 0, impressions: 0, clicks: 0, conversions: 0, convValue: 0 })
    t.cpc = t.clicks ? t.cost / t.clicks : 0
    t.cpa = t.conversions ? t.cost / t.conversions : 0
    t.roas = t.cost ? t.convValue / t.cost : 0
    return t
  }, [rows])

  if (!current) return <div className="card empty"><h3>No brand selected</h3><p>Pick or add a brand first.</p></div>
  if (loading) return <div className="muted">Loading…</div>
  if (!connected) return <ConnectFirst brand={current} what="Google Ads" />

  const scopeIssue = /scope|adwords|permission|PERMISSION_DENIED|developer token/i.test(accErr)
  const pickAccount = async (id) => { await saveConnectionConfig(current.id, 'google', { ...cfg, ads_customer: id }); reload() }

  return (
    <div>
      <PageHead title="Google Ads" sub={`${current.name} · ${ddmmmyy(range.startDate)} – ${ddmmmyy(range.endDate)}`} />

      {accErr && (
        <div className="banner err" style={{ marginBottom: 12 }}>
          {accErr}
          {scopeIssue && <> {' '}Reconnect Google on <Link className="link" to="/connections">Connections</Link> to grant the Ads scope, and make sure the developer token is set.</>}
        </div>
      )}

      {accounts && accounts.length > 0 && (
        <div className="kv-row" style={{ marginBottom: 12, flexWrap: 'wrap' }}>
          <select className="input" value={selected || ''} onChange={(e) => pickAccount(e.target.value)} style={{ maxWidth: 340 }}>
            {accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.id}){a.currency ? ' · ' + a.currency : ''}</option>)}
          </select>
        </div>
      )}
      <DateBar />
      {rowErr && <p className="banner err" style={{ marginBottom: 12 }}>{rowErr}</p>}

      {accounts === null ? <div className="muted">Loading ad accounts…</div> : accounts.length === 0 && !accErr ? (
        <div className="card hint">No Google Ads accounts were visible to this login.</div>
      ) : accounts.length > 0 && (
        <>
          <div className="metric-row">
            <Metric src="Ads" n={money(totals.cost, currency)} l="Cost" />
            <Metric src="Ads" n={int(totals.impressions)} l="Impressions" />
            <Metric src="Ads" n={int(totals.clicks)} l="Clicks" />
            <Metric src="Ads" n={int(totals.conversions)} l="Conversions" />
            <Metric src="Ads" n={money(totals.cpa, currency)} l="Cost / conv." />
            <Metric src="Ads" n={totals.roas ? totals.roas.toFixed(2) + '×' : '--'} l="ROAS" />
          </div>

          <div className="card" style={{ marginTop: 16 }}>
            <div className="drawer-head"><h3>Campaigns</h3></div>
            {rows === null ? <div className="muted">Loading campaigns…</div> : (
              <Table head={['Campaign', 'Cost', 'Impr.', 'Clicks', 'CTR', 'CPC', 'Conv.', 'Conv. value']}
                rows={rows.map((r) => [r.campaign, money(r.cost, currency), int(r.impressions), int(r.clicks), pct(r.ctr), money(r.cpc, currency), int(r.conversions), money(r.convValue, currency)])}
                empty="No spend in this period for the selected account." />
            )}
          </div>
        </>
      )}
      <p className="muted">Google Ads reuses this brand's Google connection plus a server-side developer token. Reporting is read-only. Conversions and value depend on your Ads conversion setup.</p>
    </div>
  )
}
