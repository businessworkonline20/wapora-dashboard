import { useBrands } from '../lib/brand.jsx'
import RecordManager from '../components/RecordManager.jsx'

export default function Geo() {
  const { current } = useBrands()
  return (
    <RecordManager
      brand={current} kind="geo" title="AI visibility" sub={`${current?.name || ''} · GEO evidence log`}
      intro="Record what AI assistants say about this brand. These are manual tests; no model APIs are connected yet."
      addLabel="Save result"
      fields={[
        { name: 'platform', label: 'Platform', type: 'select', required: true, options: ['ChatGPT', 'Gemini', 'Claude', 'Perplexity', 'Other'] },
        { name: 'prompt', label: 'Prompt', type: 'textarea', required: true, placeholder: 'The question you asked the AI' },
        { name: 'mentioned', label: 'Brand mentioned', type: 'select', options: ['Yes', 'No'] },
        { name: 'cited', label: 'Cited / linked', type: 'select', options: ['Yes', 'No'] },
        { name: 'notes', label: 'Evidence / notes', type: 'textarea', placeholder: 'What it said, competitors named…' },
      ]}
      renderRow={(d) => (
        <>
          <b>{d.platform}</b>
          {d.mentioned && <span className={'pill ' + (d.mentioned === 'Yes' ? 'ok' : 'off')} style={{ marginLeft: 8 }}>{d.mentioned === 'Yes' ? 'Mentioned' : 'Not mentioned'}</span>}
          {d.cited === 'Yes' && <span className="pill ok" style={{ marginLeft: 6 }}>Cited</span>}
          {d.prompt && <div className="muted" style={{ fontSize: '.84rem', marginTop: 4 }}>“{d.prompt}”</div>}
          {d.notes && <p style={{ marginTop: 6 }}>{d.notes}</p>}
        </>
      )}
    />
  )
}
