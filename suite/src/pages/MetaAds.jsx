import { Link } from 'react-router-dom'
import { useBrands } from '../lib/brand.jsx'
import { PageHead } from '../components/ui.jsx'

export default function MetaAds() {
  const { current } = useBrands()
  if (!current) return <div className="card empty"><h3>No brand selected</h3><p>Pick or add a brand first.</p></div>
  return (
    <div>
      <PageHead title="Meta Ads" sub={`${current.name} · Facebook & Instagram ads reporting`} />
      <div className="card">
        <span className="pill off">Setup required</span>
        <p style={{ marginTop: 10 }}>Live Meta Ads reporting needs, per brand:</p>
        <ul className="bullets">
          <li>An <b>ads_read</b> grant on the brand's ad account (via the Wapora Meta app)</li>
          <li>The brand's <b>ad account ID</b> (not the business portfolio ID)</li>
          <li>Meta app review for the ads_read permission before non-dev accounts work</li>
        </ul>
        <p className="muted">Reporting is read-only (spend, impressions, reach, clicks, CTR, CPC, actions). Account reach is never summed across campaigns. I'll wire per-brand connect here once the Meta app has ads permissions.</p>
      </div>
      <div className="card hint" style={{ marginTop: 16 }}>
        Until then, import Meta spend and results through <Link className="link" to="/integrations">Integrations → Other paid</Link> as normalized reports.
      </div>
    </div>
  )
}
