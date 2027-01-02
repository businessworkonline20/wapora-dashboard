import { useState } from 'react'
import { useBrands } from '../lib/brand.jsx'
import { runAudit } from '../lib/tools'
import { PageHead, int } from '../components/ui.jsx'

export default function Technical() {
  const { current } = useBrands()
  const [url, setUrl] = useState(current?.website || '')
  const [data, setData] = useState(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  if (!current) return <div className="card empty"><h3>No brand selected</h3><p>Pick or add a brand first.</p></div>

  async function audit() {
    let u = url.trim(); if (!u) return
    if (!/^https?:\/\//i.test(u)) { u = 'https://' + u; setUrl(u) }
    setBusy(true); setErr(''); setData(null)
    try { setData(await runAudit(u)) } catch (e) { setErr(e.message) }
    setBusy(false)
  }

  const flag = (ok) => <span className={'tag ' + (ok ? 'ok' : 'bad')}>{ok ? 'OK' : 'Check'}</span>

  return (
    <div>
      <PageHead title="Technical SEO" sub={`${current.name} · on-page HTML audit`} />
      <div className="card">
        <div className="filters">
          <input placeholder="https://example.com/page" value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && audit()} style={{ flex: 1, minWidth: 240 }} />
          <button className="primary" disabled={busy} onClick={audit}>{busy ? 'Auditing…' : 'Audit page'}</button>
        </div>
      </div>

      {err && <div className="banner err" style={{ marginTop: 14 }}>{err}</div>}

      {data && (
        <>
          <div className="card" style={{ marginTop: 18 }}>
            <div className="drawer-head"><h3>Result · HTTP {data.status}</h3></div>
            <div className="tbl-wrap">
              <table className="tbl audit-tbl">
                <thead><tr><th className="l">Check</th><th className="l">Value</th><th className="r">Status</th></tr></thead>
                <tbody>
                  {[
                    ['Final URL', data.url, flag(data.status >= 200 && data.status < 400)],
                    ['Title', data.title || '(missing)', flag(data.title && data.titleLength >= 10 && data.titleLength <= 65)],
                    ['Title length', data.titleLength + ' chars', flag(data.titleLength >= 10 && data.titleLength <= 65)],
                    ['Meta description', data.metaDescription || '(missing)', flag(data.metaDescription && data.metaDescriptionLength >= 50 && data.metaDescriptionLength <= 165)],
                    ['Meta length', data.metaDescriptionLength + ' chars', flag(data.metaDescriptionLength >= 50 && data.metaDescriptionLength <= 165)],
                    ['Canonical', data.canonical || '(none)', flag(!!data.canonical)],
                    ['Robots meta', data.robots || '(none)', flag(!data.robots || !/noindex/i.test(data.robots))],
                    ['H1 count', int(data.h1Count), flag(data.h1Count === 1)],
                    ['JSON-LD blocks', int(data.jsonLdBlocks), flag(data.jsonLdBlocks > 0)],
                    ['Internal links', int(data.internalLinks), flag(data.internalLinks > 0)],
                    ['External links', int(data.externalLinks), null],
                  ].map((r, i) => (
                    <tr key={i}>
                      <td className="l">{r[0]}</td>
                      <td className="audit-val">{r[1]}</td>
                      <td className="r">{r[2]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <p className="muted">Reads the returned HTML, not the JavaScript-rendered page. It never changes the site.</p>
        </>
      )}
    </div>
  )
}
