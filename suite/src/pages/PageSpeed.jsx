import { useState } from 'react'
import { useBrands } from '../lib/brand.jsx'
import { runPageSpeed } from '../lib/tools'
import { PageHead, Metric, Table, int } from '../components/ui.jsx'

const scoreClass = (s) => (s === null || s === undefined ? '' : s >= 90 ? 'good' : s >= 50 ? 'warn' : 'bad')

export default function PageSpeed() {
  const { current } = useBrands()
  const [url, setUrl] = useState(current?.website || '')
  const [device, setDevice] = useState('mobile')
  const [res, setRes] = useState({ mobile: null, desktop: null }) // null|'running'|'failed'|data
  const [ran, setRan] = useState(false)

  if (!current) return <div className="card empty"><h3>No brand selected</h3><p>Pick or add a brand first.</p></div>

  async function runBoth() {
    let u = url.trim()
    if (!u) return
    if (!/^https?:\/\//i.test(u)) { u = 'https://' + u; setUrl(u) }
    setRan(true)
    setRes({ mobile: 'running', desktop: 'running' })
    for (const strat of ['mobile', 'desktop']) {
      runPageSpeed(u, strat)
        .then((d) => setRes((r) => ({ ...r, [strat]: d })))
        .catch(() => setRes((r) => ({ ...r, [strat]: 'failed' })))
    }
  }

  const d = res[device]
  const loading = d === 'running'
  const data = d && d !== 'running' && d !== 'failed' ? d : null

  function tabLabel(dev) {
    const v = res[dev]
    if (v === 'running') return 'Testing…'
    if (v === 'failed') return 'Failed'
    if (v && v.score) return v.score.performance === null ? '--' : v.score.performance
    return 'Not tested'
  }

  return (
    <div>
      <PageHead title="PageSpeed" sub={`${current.name} · Lighthouse lab test (mobile + desktop)`} />
      <div className="card">
        <div className="filters">
          <input placeholder="https://example.com/page" value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && runBoth()} style={{ flex: 1, minWidth: 240 }} />
          <button className="primary" onClick={runBoth}>Run both tests</button>
        </div>
      </div>

      {ran && (
        <>
          <div className="seg" style={{ marginTop: 16 }}>
            {['mobile', 'desktop'].map((dev) => (
              <button key={dev} className={'seg-btn' + (device === dev ? ' on' : '')} onClick={() => setDevice(dev)}>
                <b>{dev[0].toUpperCase() + dev.slice(1)}</b>
                <span className={'seg-score ' + scoreClass(res[dev]?.score?.performance)}>{tabLabel(dev)}</span>
              </button>
            ))}
          </div>

          {loading && <div className="muted">Running {device} test… Lighthouse takes 10–30 seconds.</div>}
          {d === 'failed' && <div className="banner err" style={{ marginTop: 14 }}>The {device} test failed or hit a quota. Try again, or set a PageSpeed API key.</div>}

          {data && (
            <>
              <div className="metric-row" style={{ marginTop: 16 }}>
                <Metric n={int(data.score.performance)} l="Performance" />
                <Metric n={int(data.score.seo)} l="SEO" />
                <Metric n={int(data.score.accessibility)} l="Accessibility" />
                <Metric n={int(data.score.bestPractices)} l="Best practices" />
              </div>
              <div className="card" style={{ marginTop: 18 }}>
                <div className="drawer-head"><h3>Core metrics ({device})</h3></div>
                <Table head={['Metric', 'Value']} rows={[
                  ['Largest Contentful Paint', data.metrics.lcp || '--'],
                  ['Total Blocking Time', data.metrics.tbt || '--'],
                  ['Cumulative Layout Shift', data.metrics.cls || '--'],
                  ['First Contentful Paint', data.metrics.fcp || '--'],
                  ['Speed Index', data.metrics.si || '--'],
                ]} />
              </div>
              <div className="card" style={{ marginTop: 18 }}>
                <div className="drawer-head"><h3>Opportunities</h3></div>
                <Table head={['Opportunity', 'Estimate']} rows={data.opportunities.map((o) => [o.title, o.value || '--'])} empty="No major opportunities flagged." />
              </div>
              <p className="muted">Lab test on Google's servers; scores vary between runs and differ from field data.</p>
            </>
          )}
        </>
      )}
    </div>
  )
}
