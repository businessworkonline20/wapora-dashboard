import { useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../lib/auth.jsx'
import { BrandProvider, useBrands } from '../lib/brand.jsx'
import { DatesProvider } from '../lib/dates.jsx'
import AddBrandModal from './AddBrandModal.jsx'
import { isDemo, setDemo } from '../lib/demo'
import { getTheme, setTheme } from '../lib/theme'

function ThemeToggle() {
  const [t, setT] = useState(getTheme())
  const flip = () => { const n = t === 'dark' ? 'light' : 'dark'; setTheme(n); setT(n) }
  return <button className="themebtn" onClick={flip} title="Toggle light / dark" aria-label="Toggle theme">{t === 'dark' ? '☀' : '☾'}</button>
}

const NAV = [
  {
    group: 'Overview',
    items: [
      { to: '/', label: 'Overview', end: true },
      { to: '/marketing', label: 'Marketing overview' },
      { to: '/compare', label: 'Compare performance' },
      { to: '/insights', label: 'Insights & alerts' },
    ],
  },
  {
    group: 'Marketing',
    items: [
      { to: '/analytics', label: 'Analytics' },
      { to: '/engagement', label: 'Page engagement' },
      { to: '/instagram', label: 'Instagram' },
      { to: '/leads', label: 'Lead mapping' },
    ],
  },
  {
    group: 'SEO',
    items: [
      { to: '/rankings', label: 'Rankings' },
      { to: '/pages', label: 'Pages & indexing' },
      { to: '/technical', label: 'Technical SEO' },
      { to: '/pagespeed', label: 'PageSpeed' },
    ],
  },
  {
    group: 'Paid & leads',
    items: [
      { to: '/google-ads', label: 'Google Ads' },
      { to: '/meta-ads', label: 'Meta Ads' },
      { to: '/lead-intelligence', label: 'Lead intelligence' },
      { to: '/product-intelligence', label: 'Product intelligence' },
      { to: '/budget', label: 'Budget & targets' },
    ],
  },
  {
    group: 'Content & AI',
    items: [
      { to: '/content', label: 'Content studio' },
      { to: '/ai', label: 'AI visibility' },
      { to: '/competitors', label: 'Competitors' },
    ],
  },
  {
    group: 'Workspace',
    items: [
      { to: '/report', label: 'Report builder' },
      { to: '/tasks', label: 'Tasks' },
      { to: '/monitor', label: 'Monitoring' },
    ],
  },
  {
    group: 'Setup',
    items: [
      { to: '/connections', label: 'Connections' },
      { to: '/integrations', label: 'Imports' },
      { to: '/tracking-health', label: 'Tracking & data health' },
    ],
  },
]

function Sidebar({ mobileOpen, onNavigate }) {
  const { isSuperadmin } = useAuth()
  const [open, setOpen] = useState(() => Object.fromEntries(NAV.map((g) => [g.group, true])))
  const groups = [...NAV]
  if (isSuperadmin) groups.push({ group: 'Admin', items: [{ to: '/clients', label: 'Clients' }] })

  return (
    <aside className={'sidebar' + (mobileOpen ? ' open' : '')}>
      <div className="brandmark">
        <span className="logo" aria-hidden>W</span> wapora<span className="dot">.</span>
      </div>
      <nav>
        {groups.map((g) => (
          <div className="navgroup" key={g.group}>
            <button className="navhead" onClick={() => setOpen((o) => ({ ...o, [g.group]: !o[g.group] }))}>
              {g.group}<span className={'chev' + (open[g.group] ? ' up' : '')}>⌄</span>
            </button>
            {open[g.group] && (
              <div className="navitems">
                {g.items.map((it) => (
                  <NavLink key={it.to} to={it.to} end={it.end} onClick={onNavigate}
                    className={({ isActive }) => 'navitem' + (isActive ? ' active' : '')}>
                    {it.label}
                  </NavLink>
                ))}
              </div>
            )}
          </div>
        ))}
      </nav>
    </aside>
  )
}

function BrandSwitcher() {
  const { brands, current, setCurrent } = useBrands()
  const [adding, setAdding] = useState(false)
  return (
    <div className="switcher">
      <select value={current?.id || ''} onChange={(e) => setCurrent(brands.find((b) => b.id === e.target.value))}>
        {brands.length === 0 && <option value="">No brands yet</option>}
        {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
      </select>
      <button className="addbrand" onClick={() => setAdding(true)}>+ Add brand</button>
      {adding && <AddBrandModal onClose={() => setAdding(false)} />}
    </div>
  )
}

function AccountMenu() {
  const { profile, session, signOut } = useAuth()
  const [open, setOpen] = useState(false)
  const email = profile?.email || session?.user?.email || ''
  const name = profile?.full_name || email.split('@')[0]
  const initial = (name[0] || '?').toUpperCase()
  return (
    <div className="account">
      <button className="acctbtn" onClick={() => setOpen((o) => !o)}>
        <span className="avatar">{initial}</span>
        <span className="acctmeta"><b>{name}</b><em>{email}</em></span>
      </button>
      {open && (
        <div className="acctmenu">
          <div className="acctmenu-head">{email}</div>
          <button className="logout" onClick={() => setDemo(!isDemo())}>{isDemo() ? 'Turn off demo data' : 'Show demo data'}</button>
          <button className="logout" onClick={signOut}>Log out</button>
        </div>
      )}
    </div>
  )
}

export default function Shell({ children }) {
  const [navOpen, setNavOpen] = useState(false)
  return (
    <BrandProvider>
      <DatesProvider>
      <div className="app">
        <Sidebar mobileOpen={navOpen} onNavigate={() => setNavOpen(false)} />
        {navOpen && <div className="nav-backdrop" onClick={() => setNavOpen(false)} />}
        <div className="main">
          <header className="topbar">
            <button className="hamburger" aria-label="Menu" onClick={() => setNavOpen((o) => !o)}>☰</button>
            <BrandSwitcher />
            <div className="spacer" />
            <ThemeToggle />
            <AccountMenu />
          </header>
          <main className="content">
            {isDemo() && <div className="demo-banner">Demo data — sample numbers for preview, not live. Turn off in the account menu.</div>}
            {children}
          </main>
        </div>
      </div>
      </DatesProvider>
    </BrandProvider>
  )
}
