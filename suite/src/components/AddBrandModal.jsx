import { useState } from 'react'
import { useAuth } from '../lib/auth.jsx'
import { useBrands } from '../lib/brand.jsx'
import { createBrand } from '../lib/data'

// Real add-brand: inserts a row into `brands` (RLS scopes it to the user's
// workspace). A new brand starts empty until its accounts are connected.
export default function AddBrandModal({ onClose }) {
  const { profile } = useAuth()
  const { refresh, setCurrent } = useBrands()
  const [name, setName] = useState('')
  const [website, setWebsite] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  async function save(e) {
    e.preventDefault()
    const n = name.trim()
    if (!n) { setErr('Enter a brand name.'); return }
    if (!profile?.workspace_id) {
      setErr('Your account has no workspace yet. (Superadmin workspace setup is pending.)')
      return
    }
    setBusy(true); setErr('')
    const { data, error } = await createBrand({ name: n, website, workspace_id: profile.workspace_id })
    setBusy(false)
    if (error) { setErr(error.message); return }
    await refresh()
    if (data) setCurrent(data)
    onClose()
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={save}>
        <h3>Add a brand</h3>
        <p className="sub">A new workspace with its own connected accounts.</p>
        <label>Brand name</label>
        <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Acme Retail" />
        <label>Website (optional)</label>
        <input value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="acme.com" />
        {err && <div className="err">{err}</div>}
        <div className="modal-row">
          <button type="button" className="ghost" onClick={onClose}>Cancel</button>
          <button type="submit" className="primary" disabled={busy}>{busy ? 'Adding…' : 'Add brand'}</button>
        </div>
      </form>
    </div>
  )
}
