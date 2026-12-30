import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useBrands } from '../lib/brand.jsx'
import { useConnection } from '../lib/hooks'
import { useDates } from '../lib/dates.jsx'
import SetupPicker from '../components/SetupPicker.jsx'
import { listSnapshots } from '../lib/data'
import { ddmmmyy, ga4Totals, ga4Channels, ga4Campaigns } from '../lib/google'
import { PageHead, Metric, Table, DateBar, ConnectFirst, int } from '../components/ui.jsx'

const MODES = ['All', 'Organic', 'Paid']
const PAID_PROVIDERS = ['linkedin_ads', 'microsoft_ads', 'other_paid']
const inMode = (channel, mode) => mode === 'All' ? true : mode === 'Organic' ? /organic|direct|referral|email/i.test(channel) : /paid|display|cpc|social ads/i.test(channel)

export default function Marketing() {
  const { current } = useBrands()
  const navigate = useNavigate()
  const { conn, loading, reload } = useConnection(current, 'google')
  const { range } = useDates()
  const [mode, setMode] = useState('All')
  const [totals, setTotals] = useState(null)
  const [channels, setChannels] = useState([])
  const [campaigns, setCampaigns] = useState([])
  const [snaps, setSnaps] = useState([])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const prop = conn?.config?.ga4_property

  useEffect(() => {
    if (!prop) return
    let alive = true; setBusy(true); setErr('')
    Promise.allSettled([
      ga4Totals(current.id, prop, range.startDate, range.endDate),
      ga4Channels(current.id, prop, range.startDate, range.endDate),
      ga4Campaigns(current.id, prop, range.startDate, range.endDate),
    ]).then((r) => {
      if (!alive) return
      setTotals(r[0].status === 'fulfilled' ? r[0].value : null)
      setChannels(r[1].status === 'fulfilled' ? r[1].value : [])
      setCampaigns(r[2].status === 'fulfilled' ? r[2].value : [])
      if (r.find((x) => x.status === 'rejected')) setErr('Some data could not load.')
      setBusy(false)
    })
    listSnapshots(current.id).then(({ data }) => setSnaps(data || []))
  }, [prop, current?.id, range])

  const shownChannels = useMemo(() => channels.filter((c) => inMode(c.channel, mode)), [channels, mode])
  const shownCampaigns = useMemo(() => campaigns.filter((c) => inMode(c.channel, mode)), [campaigns, mode])
  const paidSnaps = useMemo(() => PAID_PROVIDERS.map((p) => snaps.find((s) => s.provider === p)).filter(Boolean), [snaps])
  const paidSpend = useMemo(() => paidSnaps.reduce((s, r) => s + (Number(r.metrics.spend) || 0), 0), [paidSnaps])

  if (!current) return <div className="card empty"><h3>No brand selected</h3><p>Pick or add a brand first.</p></div>
  if (loading) return <div className="muted">Loading…</div>
  if (!conn || conn.status !== 'connected') return <ConnectFirst brand={current} what="marketing overview" />
  if (!prop) return <SetupPicker brand={current} onSaved={reload} />

  const t = totals || {}
  const totSessions = shownChannels.reduce((s, c) => s + (c.sessions || 0), 0)
  const totKeyEvents = shownChannels.reduce((s, c) => s + (c.keyEvents || 0), 0)

  return (
    <div>
      <PageHead title="Marketing overview" sub={`${current.name} · ${ddmmmyy(range.startDate)} – ${ddmmmyy(range.endDate)}`} />
      <div className="daterow" style={{ marginBottom: 10 }}>
        {MODES.map((m) => <button key={m} className={'chip' + (mode === m ? ' on' : '')} onClick={() => setMode(m)}>{m}</button>)}
      </div>
      <DateBar />
      {err && <div className="banner err" style={{ marginTop: 12 }}>{err}</div>}

      <div className="metric-row" style={{ marginTop: 18 }}>
        <Metric src="GA4" n={int(totSessions)} l={`Sessions (${mode})`} onClick={() => navigate('/analytics')} />
        <Metric src="GA4" n={int(totKeyEvents)} l="Key events" onClick={() => navigate('/analytics')} />
        <Metric src="GA4" n={int(t.activeUsers)} l="Active users" onClick={() => navigate('/analytics')} />
        <Metric src="Imported" n={paidSnaps.length ? int(paidSpend) : '--'} l="Paid spend" onClick={() => navigate('/integrations')} />
      </div>

      <div className="card" style={{ marginTop: 18 }}>
        <div className="drawer-head"><h3>Channels</h3></div>
        <Table head={['Channel', 'Sessions', 'Key events']} rows={shownChannels.map((c) => [c.channel, int(c.sessions), int(c.keyEvents)])}
          empty={busy ? 'Loading…' : 'No channel data for this mode.'} />
      </div>

      <div className="card" style={{ marginTop: 18 }}>
        <div className="drawer-head"><h3>Campaign attribution</h3></div>
        <Table head={['Channel', 'Campaign', 'Source / medium', 'Sessions', 'Key events']}
          rows={shownCampaigns.map((c) => [c.channel, c.campaign, c.sourceMedium, int(c.sessions), int(c.keyEvents)])}
          empty={busy ? 'Loading…' : 'No campaign data for this mode.'} />
      </div>

      {mode !== 'Organic' && (
        <div className="card" style={{ marginTop: 18 }}>
          <div className="drawer-head"><h3>Paid (imported)</h3><button className="mini" onClick={() => navigate('/integrations')}>Import</button></div>
          <Table head={['Source', 'Spend', 'Clicks', 'Leads']}
            rows={paidSnaps.map((s) => [s.provider.replace(/_/g, ' '), int(s.metrics.spend), int(s.metrics.clicks), int(s.metrics.leads ?? s.metrics.conversions)])}
            empty="No paid imports yet. Direct Google/Meta Ads need their own setup; import others on Imports." />
        </div>
      )}
      <p className="muted">GA4 attribution and direct ad-platform delivery use different rules; don't read provider spend as GA4 sessions.</p>
    </div>
  )
}
