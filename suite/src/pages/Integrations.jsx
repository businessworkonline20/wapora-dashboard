import { useEffect, useMemo, useState } from 'react'
import { useBrands } from '../lib/brand.jsx'
import { listSnapshots, importSnapshot, deleteSnapshot } from '../lib/data'
import { defaultRange } from '../lib/google'
import { PageHead, Table, int } from '../components/ui.jsx'

// The V25 adapter registry — normalized aggregate import (not live native fetch).
const REGISTRY = [
  { id: 'pipeline_crm', name: 'Pipeline CRM', cat: 'CRM & revenue', metrics: ['inbound_leads', 'qualified_leads', 'meetings_scheduled', 'demos_completed', 'won_deals', 'lost_deals', 'revenue'] },
  { id: 'linkedin_ads', name: 'LinkedIn Ads', cat: 'Paid media', metrics: ['impressions', 'clicks', 'spend', 'conversions', 'leads'] },
  { id: 'microsoft_ads', name: 'Microsoft Ads', cat: 'Paid media', metrics: ['impressions', 'clicks', 'spend', 'conversions', 'leads'] },
  { id: 'other_paid', name: 'Other paid media', cat: 'Paid media', metrics: ['impressions', 'clicks', 'spend', 'conversions', 'leads'] },
  { id: 'facebook_organic', name: 'Facebook Pages', cat: 'Organic social', metrics: ['impressions', 'reach', 'engagements', 'followers', 'clicks'] },
  { id: 'instagram_organic', name: 'Instagram Business', cat: 'Organic social', metrics: ['impressions', 'reach', 'engagements', 'followers', 'clicks'] },
  { id: 'linkedin_organic', name: 'LinkedIn Pages', cat: 'Organic social', metrics: ['impressions', 'engagements', 'followers', 'clicks'] },
  { id: 'youtube', name: 'YouTube', cat: 'Organic social', metrics: ['views', 'watch_minutes', 'subscribers', 'engagements'] },
  { id: 'x', name: 'X', cat: 'Organic social', metrics: ['impressions', 'engagements', 'clicks', 'followers'] },
  { id: 'whatsapp', name: 'WhatsApp Business', cat: 'Messaging', metrics: ['sent', 'delivered', 'read', 'replies', 'leads'] },
  { id: 'email', name: 'Email marketing', cat: 'Messaging', metrics: ['sent', 'delivered', 'opens', 'clicks', 'unsubscribes', 'leads'] },
  { id: 'openai', name: 'ChatGPT / OpenAI', cat: 'AI visibility', metrics: ['samples', 'mentions', 'citations', 'spend'] },
  { id: 'gemini', name: 'Gemini', cat: 'AI visibility', metrics: ['samples', 'mentions', 'citations', 'spend'] },
  { id: 'claude', name: 'Claude', cat: 'AI visibility', metrics: ['samples', 'mentions', 'citations', 'spend'] },
  { id: 'perplexity', name: 'Perplexity / other AI', cat: 'AI visibility', metrics: ['samples', 'mentions', 'citations', 'spend'] },
  { id: 'backlinks', name: 'Competitor & backlinks', cat: 'SEO intelligence', metrics: ['referring_domains', 'backlinks', 'ranking_keywords'] },
  { id: 'gtm', name: 'Google Tag Manager', cat: 'Tracking health', metrics: ['checks', 'passed_checks', 'failed_checks'] },
  { id: 'pixel_capi', name: 'Meta Pixel & CAPI', cat: 'Tracking health', metrics: ['checks', 'passed_checks', 'failed_checks'] },
]
const needsCurrency = (p) => p.metrics.some((m) => m === 'spend' || m === 'revenue')
const label = (k) => k.replace(/_/g, ' ')

export default function Integrations() {
  const { current } = useBrands()
  const [providerId, setProviderId] = useState(REGISTRY[0].id)
  const [range, setRange] = useState(() => defaultRange(28))
  const [currency, setCurrency] = useState('INR')
  const [vals, setVals] = useState({})
  const [snaps, setSnaps] = useState(null)
  const [msg, setMsg] = useState(null)
  const [saving, setSaving] = useState(false)

  const provider = REGISTRY.find((p) => p.id === providerId)

  function load() { if (current) listSnapshots(current.id).then(({ data }) => setSnaps(data)) }
  useEffect(() => { load() }, [current?.id])

  const byCat = useMemo(() => {
    const m = {}; for (const p of REGISTRY) (m[p.cat] ||= []).push(p); return m
  }, [])

  if (!current) return <div className="card empty"><h3>No brand selected</h3><p>Pick or add a brand first.</p></div>

  async function doImport() {
    const metrics = {}
    for (const k of provider.metrics) {
      const v = vals[k]
      if (v !== undefined && v !== '' && !Number.isNaN(Number(v))) metrics[k] = Number(v)
    }
    if (Object.keys(metrics).length === 0) { setMsg({ type: 'err', text: 'Enter at least one metric.' }); return }
    setSaving(true); setMsg(null)
    const { error } = await importSnapshot(current.id, providerId, { start_date: range.startDate, end_date: range.endDate, currency: needsCurrency(provider) ? currency : null, metrics })
    setSaving(false)
    if (error) setMsg({ type: 'err', text: 'Import failed. The storage table may not be set up yet.' })
    else { setMsg({ type: 'ok', text: `${provider.name} report imported for ${range.startDate} – ${range.endDate}.` }); setVals({}); load() }
  }
  async function remove(id) { await deleteSnapshot(id); load() }

  return (
    <div>
      <PageHead title="Import reports" sub={`${current.name} · bring in data from tools not connected directly`} />
      <p className="muted" style={{ marginTop: -8, marginBottom: 14 }}>
        For channels Wapora doesn't connect directly yet (LinkedIn Ads, Microsoft Ads, your CRM, email, WhatsApp, AI tools…), paste the totals for a date range here and they show up across the dashboard. Numbers only — never names, emails or individual records. This is manual entry, not a live connection.
      </p>
      {msg && <div className={'banner ' + (msg.type === 'ok' ? 'ok' : 'err')}>{msg.text}</div>}

      <div className="card">
        <div className="form-grid">
          <label className="fld">
            <span>Provider</span>
            <select value={providerId} onChange={(e) => { setProviderId(e.target.value); setVals({}) }}>
              {Object.entries(byCat).map(([cat, ps]) => (
                <optgroup key={cat} label={cat}>{ps.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</optgroup>
              ))}
            </select>
          </label>
          <label className="fld"><span>Start date</span><input type="date" value={range.startDate} max={range.endDate} onChange={(e) => setRange({ ...range, startDate: e.target.value })} /></label>
          <label className="fld"><span>End date</span><input type="date" value={range.endDate} min={range.startDate} onChange={(e) => setRange({ ...range, endDate: e.target.value })} /></label>
          {needsCurrency(provider) && <label className="fld"><span>Currency</span><input type="text" value={currency} onChange={(e) => setCurrency(e.target.value.toUpperCase())} maxLength={3} /></label>}
        </div>
        <div className="form-grid" style={{ marginTop: 6 }}>
          {provider.metrics.map((k) => (
            <label className="fld" key={k}><span>{label(k)}</span>
              <input type="number" min="0" step="any" placeholder="leave blank if unknown" value={vals[k] ?? ''} onChange={(e) => setVals({ ...vals, [k]: e.target.value })} /></label>
          ))}
        </div>
        <button className="primary" style={{ marginTop: 14 }} disabled={saving} onClick={doImport}>{saving ? 'Importing…' : 'Import report'}</button>
      </div>

      <div className="card" style={{ marginTop: 18 }}>
        <div className="drawer-head"><h3>Imported reports</h3></div>
        {snaps === null ? <div className="muted">Loading…</div> : (
          <Table
            head={['Provider', 'Period', 'Currency', 'Metrics', '']}
            rows={snaps.map((s) => [
              REGISTRY.find((p) => p.id === s.provider)?.name || s.provider,
              `${s.start_date} → ${s.end_date}`,
              s.currency || '--',
              Object.entries(s.metrics || {}).map(([k, v]) => `${label(k)} ${int(v)}`).join(', '),
              <button className="mini" onClick={() => remove(s.id)}>Delete</button>,
            ])}
            empty="No reports imported yet."
          />
        )}
      </div>
    </div>
  )
}
