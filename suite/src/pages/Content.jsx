import { useBrands } from '../lib/brand.jsx'
import RecordManager from '../components/RecordManager.jsx'

export default function Content() {
  const { current } = useBrands()
  return (
    <RecordManager
      brand={current} kind="content" title="Content studio" sub={`${current?.name || ''} · briefs & planning`}
      intro="Plan content and save briefs. This stores your plans; it doesn't publish anything."
      addLabel="Save brief"
      fields={[
        { name: 'topic', label: 'Topic / title', type: 'text', required: true, placeholder: 'e.g. Grocery delivery for apartments' },
        { name: 'format', label: 'Format', type: 'select', options: ['Blog post', 'Landing page', 'Guide', 'Comparison', 'FAQ', 'Product page'] },
        { name: 'keyword', label: 'Target keyword', type: 'text', placeholder: 'primary keyword' },
        { name: 'brief', label: 'Brief', type: 'textarea', placeholder: 'Angle, outline, key points…' },
      ]}
      renderRow={(d) => (
        <>
          <b>{d.topic}</b>{d.format && <span className="pill off" style={{ marginLeft: 8 }}>{d.format}</span>}
          {d.keyword && <div className="muted" style={{ fontSize: '.84rem' }}>Keyword: {d.keyword}</div>}
          {d.brief && <p style={{ marginTop: 6 }}>{d.brief}</p>}
        </>
      )}
    />
  )
}
