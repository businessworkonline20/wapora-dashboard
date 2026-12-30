import { useEffect, useState } from 'react'
import { listGa4Properties, listGscSites } from '../lib/google'
import { saveConnectionConfig } from '../lib/data'

// Shown on any module once Google is connected but the brand hasn't yet chosen
// which GA4 property and Search Console site to report on.
export default function SetupPicker({ brand, onSaved }) {
  const [props, setProps] = useState(null)
  const [sites, setSites] = useState(null)
  const [ga4, setGa4] = useState('')
  const [gsc, setGsc] = useState('')
  const [err, setErr] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    listGa4Properties(brand.id).then(setProps).catch((e) => { setProps([]); setErr(e.message) })
    listGscSites(brand.id).then(setSites).catch((e) => { setSites([]); setErr(e.message) })
  }, [brand.id])

  async function save() {
    setSaving(true); setErr('')
    const { config, error } = await saveConnectionConfig(brand.id, 'google', { ga4_property: ga4, gsc_site: gsc })
    setSaving(false)
    if (error) setErr('Could not save. Try again.')
    else onSaved(config)
  }

  return (
    <div>
      <div className="pagehead"><h2>Finish Google setup</h2><p>Google is connected for {brand.name}. Pick which property and site to report on.</p></div>
      {err && <div className="banner err">{err}</div>}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 4, maxWidth: 520 }}>
        <label className="fld"><span>GA4 property</span>
          <select value={ga4} onChange={(e) => setGa4(e.target.value)}>
            <option value="">{props === null ? 'Loading…' : props.length ? 'Select a property' : 'No properties found'}</option>
            {(props || []).map((p) => <option key={p.id} value={p.id}>{p.label} ({p.id})</option>)}
          </select>
        </label>
        <label className="fld" style={{ marginTop: 10 }}><span>Search Console site</span>
          <select value={gsc} onChange={(e) => setGsc(e.target.value)}>
            <option value="">{sites === null ? 'Loading…' : sites.length ? 'Select a site' : 'No sites found'}</option>
            {(sites || []).map((s) => <option key={s.site} value={s.site}>{s.site}</option>)}
          </select>
        </label>
        <button className="primary" style={{ marginTop: 16, alignSelf: 'flex-start' }} disabled={!ga4 || !gsc || saving} onClick={save}>
          {saving ? 'Saving…' : 'Save and load data'}
        </button>
        {(props?.length === 0 || sites?.length === 0) && <p className="muted">If a list is empty, the connected Google account may not have access to a GA4 property or a verified Search Console site. Reconnect with the right account on Connections.</p>}
      </div>
    </div>
  )
}
