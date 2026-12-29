import { useEffect, useState } from 'react'
import { adminStats } from '../lib/data'

// Superadmin oversight: counts now; per-client drill-down (brands + what each
// has connected, agents, active-now) comes next against the same tables.
export default function Clients() {
  const [stats, setStats] = useState(null)

  useEffect(() => { adminStats().then(setStats) }, [])

  return (
    <div>
      <div className="pagehead">
        <h2>Clients</h2>
        <p>Everyone on the platform, at a glance. You see all of it; clients see only their own.</p>
      </div>
      <div className="stat-row">
        <div className="stat"><div className="n">{stats ? stats.clients : '—'}</div><div className="l">Clients</div></div>
        <div className="stat"><div className="n">{stats ? stats.brands : '—'}</div><div className="l">Brands</div></div>
        <div className="stat"><div className="n">{stats ? stats.agents : '—'}</div><div className="l">Agent accounts</div></div>
        <div className="stat"><div className="n">—</div><div className="l">Active now</div></div>
      </div>
      <div className="card hint">
        Per-client drill-down (each client's brands, what they've connected, their agents,
        and who's active) is next - built against the same tables.
      </div>
    </div>
  )
}
