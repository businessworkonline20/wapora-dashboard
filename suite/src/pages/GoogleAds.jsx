import { Link } from 'react-router-dom'
import { useBrands } from '../lib/brand.jsx'
import { PageHead } from '../components/ui.jsx'

export default function GoogleAds() {
  const { current } = useBrands()
  if (!current) return <div className="card empty"><h3>No brand selected</h3><p>Pick or add a brand first.</p></div>
  return (
    <div>
      <PageHead title="Google Ads" sub={`${current.name} · paid search reporting`} />
      <div className="card">
        <span className="pill off">Setup required</span>
        <p style={{ marginTop: 10 }}>Live Google Ads reporting needs a few one-time pieces that are separate from the Analytics connection:</p>
        <ul className="bullets">
          <li>A <b>Google Ads developer token</b> (applied for once, on the Wapora Google Ads manager account)</li>
          <li>A <b>separate OAuth grant</b> with the AdWords scope, per brand</li>
          <li>The brand's <b>Google Ads customer ID</b> (and manager ID if accessed through one)</li>
        </ul>
        <p className="muted">Reporting is read-only. Once the developer token is approved I'll wire per-brand connect here, the same way Analytics works.</p>
      </div>
      <div className="card hint" style={{ marginTop: 16 }}>
        Until then, you can pull spend, clicks and conversions in through <Link className="link" to="/integrations">Integrations → Other paid / LinkedIn / Microsoft</Link> as normalized reports.
      </div>
    </div>
  )
}
