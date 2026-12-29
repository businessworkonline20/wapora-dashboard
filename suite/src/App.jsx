import { Routes, Route, Navigate } from 'react-router-dom'
import { useAuth } from './lib/auth.jsx'
import Login from './pages/Login.jsx'
import Shell from './components/Shell.jsx'
import Overview from './pages/Overview.jsx'
import Analytics from './pages/Analytics.jsx'
import Engagement from './pages/Engagement.jsx'
import Rankings from './pages/Rankings.jsx'
import Pages from './pages/Pages.jsx'
import Technical from './pages/Technical.jsx'
import PageSpeed from './pages/PageSpeed.jsx'
import Connections from './pages/Connections.jsx'
import Clients from './pages/Clients.jsx'

export default function App() {
  const { loading, session, isSuperadmin } = useAuth()

  if (loading) return <div className="boot">Loading…</div>
  if (!session) return <Login />

  return (
    <Shell>
      <Routes>
        <Route path="/" element={<Overview />} />
        <Route path="/analytics" element={<Analytics />} />
        <Route path="/engagement" element={<Engagement />} />
        <Route path="/rankings" element={<Rankings />} />
        <Route path="/pages" element={<Pages />} />
        <Route path="/technical" element={<Technical />} />
        <Route path="/pagespeed" element={<PageSpeed />} />
        <Route path="/connections" element={<Connections />} />
        {isSuperadmin && <Route path="/clients" element={<Clients />} />}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Shell>
  )
}
