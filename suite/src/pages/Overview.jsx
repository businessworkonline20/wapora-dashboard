import { useBrands } from '../lib/brand.jsx'

export default function Overview() {
  const { current, loading } = useBrands()

  if (loading) return <div className="card">Loading brands…</div>
  if (!current) return (
    <div className="card empty">
      <h3>No brand yet</h3>
      <p>Add a brand from the switcher above to get started. A new brand starts empty until you connect its accounts.</p>
    </div>
  )

  return (
    <div>
      <div className="pagehead">
        <h2>{current.name}</h2>
        <p>{current.website || 'No website set'}</p>
      </div>
      <div className="stat-row">
        {['Website sessions', 'Key events', 'Attribution rows', 'Leads'].map((l) => (
          <div className="stat" key={l}>
            <div className="n">—</div>
            <div className="l">{l}</div>
          </div>
        ))}
      </div>
      <div className="card hint">
        Connect this brand's Google, Meta, YouTube or LinkedIn accounts on the
        <b> Connections</b> page to start seeing data here.
      </div>
    </div>
  )
}
