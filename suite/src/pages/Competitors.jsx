import { useBrands } from '../lib/brand.jsx'
import RecordManager from '../components/RecordManager.jsx'

export default function Competitors() {
  const { current } = useBrands()
  return (
    <RecordManager
      brand={current} kind="competitor" title="Competitors" sub={`${current?.name || ''} · tracked competitors`}
      intro="Keep notes on competitors. This is a manual list, not an automated ranking database."
      addLabel="Save competitor"
      fields={[
        { name: 'name', label: 'Competitor', type: 'text', required: true, placeholder: 'Competitor name' },
        { name: 'url', label: 'Website', type: 'url', placeholder: 'https://…' },
        { name: 'notes', label: 'Observations', type: 'textarea', placeholder: 'Positioning, strengths, gaps…' },
      ]}
      renderRow={(d) => (
        <>
          <b>{d.name}</b>
          {d.url && <div><a className="link" href={d.url} target="_blank" rel="noreferrer">{d.url}</a></div>}
          {d.notes && <p style={{ marginTop: 6 }}>{d.notes}</p>}
        </>
      )}
    />
  )
}
