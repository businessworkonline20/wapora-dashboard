import { useEffect, useState } from 'react'
import { listRecords, addRecord, deleteRecord } from '../lib/data'
import { PageHead } from './ui.jsx'

// Generic per-brand list + add-form + delete for a record `kind`.
// fields: [{ name, label, type: 'text'|'textarea'|'url'|'select'|'check', placeholder, options }]
// renderRow(data) -> JSX summary for a saved record.
export default function RecordManager({ brand, kind, title, sub, intro, fields, renderRow, addLabel = 'Add' }) {
  const [rows, setRows] = useState(null)
  const [form, setForm] = useState({})
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')

  function load() { listRecords(brand.id, kind).then(({ data, error }) => { setRows(data); if (error) setErr('Storage not ready yet.') }) }
  useEffect(() => { if (brand) load() }, [brand?.id, kind])

  if (!brand) return <div className="card empty"><h3>No brand selected</h3><p>Pick or add a brand first.</p></div>

  const required = fields.filter((f) => f.required).map((f) => f.name)
  const canSave = required.every((n) => (form[n] || '').toString().trim())

  async function save() {
    setSaving(true); setErr('')
    const { error } = await addRecord(brand.id, kind, form)
    setSaving(false)
    if (error) setErr('Could not save. The storage table may not be set up yet.')
    else { setForm({}); load() }
  }
  async function remove(id) { await deleteRecord(id); load() }

  return (
    <div>
      <PageHead title={title} sub={sub} />
      {intro && <p className="muted" style={{ marginTop: -8, marginBottom: 14 }}>{intro}</p>}
      {err && <div className="banner err">{err}</div>}

      <div className="card">
        <div className="form-grid">
          {fields.map((f) => (
            <label key={f.name} className={'fld' + (f.type === 'textarea' ? ' wide' : '')}>
              <span>{f.label}{f.required && ' *'}</span>
              {f.type === 'textarea' ? (
                <textarea rows={3} placeholder={f.placeholder || ''} value={form[f.name] || ''} onChange={(e) => setForm({ ...form, [f.name]: e.target.value })} />
              ) : f.type === 'select' ? (
                <select value={form[f.name] || ''} onChange={(e) => setForm({ ...form, [f.name]: e.target.value })}>
                  <option value="">Select…</option>
                  {f.options.map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              ) : f.type === 'check' ? (
                <input type="checkbox" checked={!!form[f.name]} onChange={(e) => setForm({ ...form, [f.name]: e.target.checked })} />
              ) : (
                <input type={f.type === 'url' ? 'url' : 'text'} placeholder={f.placeholder || ''} value={form[f.name] || ''} onChange={(e) => setForm({ ...form, [f.name]: e.target.value })} />
              )}
            </label>
          ))}
        </div>
        <button className="primary" style={{ marginTop: 14 }} disabled={!canSave || saving} onClick={save}>{saving ? 'Saving…' : addLabel}</button>
      </div>

      <div style={{ marginTop: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
        {rows === null && <div className="muted">Loading…</div>}
        {rows && rows.length === 0 && <div className="card hint">Nothing saved yet for {brand.name}.</div>}
        {rows && rows.map((r) => (
          <div className="card rec" key={r.id}>
            <div className="rec-body">{renderRow(r.data)}</div>
            <button className="mini" onClick={() => remove(r.id)}>Delete</button>
          </div>
        ))}
      </div>
    </div>
  )
}
