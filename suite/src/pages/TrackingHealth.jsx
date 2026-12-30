import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useBrands } from '../lib/brand.jsx'
import { listConnections, listSnapshots } from '../lib/data'
import { ddmmmyy } from '../lib/google'
import { PageHead, Table } from '../components/ui.jsx'

const PROVIDER_LABEL = { linkedin_ads: 'LinkedIn Ads', microsoft_ads: 'Microsoft Ads', other_paid: 'Other paid', pipeline_crm: 'Pipeline CRM', facebook_organic: 'Facebook', instagram_organic: 'Instagram organic', youtube: 'YouTube', email: 'Email', whatsapp: 'WhatsApp', backlinks: 'Backlinks', gtm: 'GTM', pixel_capi: 'Meta Pixel/CAPI' }

export default function TrackingHealth() {
  const { current } = useBrands()
  const navigate = useNavigate()
  const [conns, setConns] = useState(null)
  const [snaps, setSnaps] = useState([])

  useEffect(() => {
    if (!current) return
    listConnections(current.id).then(({ data }) => setConns(data))
    listSnapshots(current.id).then(({ data }) => setSnaps(data || []))
  }, [current?.id])

  if (!current) return <div className="card empty"><h3>No brand selected</h3><p>Pick or add a brand first.</p></div>

  const google = (conns || []).find((c) => c.provider === 'google')
  const instagram = (conns || []).find((c) => c.provider === 'instagram')
  const ok = (b) => b ? <span className="tag ok">Healthy</span> : <span className="tag bad">Action needed</span>
  const neutral = (txt) => <span className="tag">{txt}</span>

  const googleReady = google?.status === 'connected' && google?.config?.gsc_site && google?.config?.ga4_property
  const rows = [
    ['Search Console', google?.status === 'connected' ? (google.config?.gsc_site || 'No site selected') : 'Not connected', google?.config?.gsc_site ? ok(true) : ok(false)],
    ['Google Analytics (GA4)', google?.status === 'connected' ? (google.config?.ga4_property ? 'Property ' + google.config.ga4_property : 'No property selected') : 'Not connected', google?.config?.ga4_property ? ok(true) : ok(false)],
    ['Lead event mapping', (google?.config?.lead_events || []).length ? (google.config.lead_events.join(', ')) : 'No events mapped', (google?.config?.lead_events || []).length ? ok(true) : neutral('Optional')],
    ['Instagram', instagram?.status === 'connected' ? (instagram.account_label || 'Connected') : 'Not connected', instagram?.status === 'connected' ? ok(true) : neutral('Optional')],
  ]

  const importRows = snaps.map((s) => [
    PROVIDER_LABEL[s.provider] || s.provider,
    `${s.start_date} → ${s.end_date}`,
    neutral('Imported ' + ddmmmyy(s.imported_at.slice(0, 10))),
  ])

  return (
    <div>
      <PageHead title="Tracking & data health" sub={`${current.name} · connections, freshness and gaps`} />
      {!googleReady && <div className="banner err" style={{ marginBottom: 14 }}>Google isn't fully set up for this brand. <a className="link" onClick={() => navigate('/connections')}>Fix on Connections</a>.</div>}

      <div className="card">
        <div className="drawer-head"><h3>Direct connections</h3><button className="mini" onClick={() => navigate('/connections')}>Manage</button></div>
        <Table head={['Source', 'Detail', 'Status']} rows={rows} />
      </div>

      <div className="card" style={{ marginTop: 18 }}>
        <div className="drawer-head"><h3>Imported sources (freshness)</h3><button className="mini" onClick={() => navigate('/integrations')}>Imports</button></div>
        <Table head={['Source', 'Covered period', 'Last import']} rows={importRows} empty="No imported reports yet." />
      </div>
      <p className="muted">A connection showing healthy means it's set up — it doesn't guarantee every API call succeeds. Imported reports are only valid for the exact period shown.</p>
    </div>
  )
}
