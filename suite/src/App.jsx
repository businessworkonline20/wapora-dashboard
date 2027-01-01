import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { useAuth } from './lib/auth.jsx'
import Login from './pages/Login.jsx'
import Shell from './components/Shell.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import Overview from './pages/Overview.jsx'
import Marketing from './pages/Marketing.jsx'
import Compare from './pages/Compare.jsx'
import Insights from './pages/Insights.jsx'
import TrackingHealth from './pages/TrackingHealth.jsx'
import LeadIntel from './pages/LeadIntel.jsx'
import ProductIntel from './pages/ProductIntel.jsx'
import Budget from './pages/Budget.jsx'
import Report from './pages/Report.jsx'
import Analytics from './pages/Analytics.jsx'
import Engagement from './pages/Engagement.jsx'
import LeadMapping from './pages/LeadMapping.jsx'
import Monitoring from './pages/Monitoring.jsx'
import Rankings from './pages/Rankings.jsx'
import Pages from './pages/Pages.jsx'
import Technical from './pages/Technical.jsx'
import PageSpeed from './pages/PageSpeed.jsx'
import GoogleAds from './pages/GoogleAds.jsx'
import MetaAds from './pages/MetaAds.jsx'
import Instagram from './pages/Instagram.jsx'
import Content from './pages/Content.jsx'
import Geo from './pages/Geo.jsx'
import Competitors from './pages/Competitors.jsx'
import Tasks from './pages/Tasks.jsx'
import Integrations from './pages/Integrations.jsx'
import Connections from './pages/Connections.jsx'
import Clients from './pages/Clients.jsx'

export default function App() {
  const { loading, session, profileLoading, isSuperadmin } = useAuth()

  const location = useLocation()
  if (loading) return <div className="boot">Loading…</div>
  if (!session) return <Login />
  // Wait for the profile before rendering routes, so superadmin-only routes
  // (e.g. /clients) aren't missed on a direct load/refresh and bounced to Home.
  if (profileLoading) return <div className="boot">Loading…</div>

  return (
    <Shell>
      <ErrorBoundary key={location.pathname}>
      <Routes>
        <Route path="/" element={<Overview />} />
        <Route path="/marketing" element={<Marketing />} />
        <Route path="/compare" element={<Compare />} />
        <Route path="/insights" element={<Insights />} />
        <Route path="/tracking-health" element={<TrackingHealth />} />
        <Route path="/lead-intelligence" element={<LeadIntel />} />
        <Route path="/product-intelligence" element={<ProductIntel />} />
        <Route path="/budget" element={<Budget />} />
        <Route path="/report" element={<Report />} />
        <Route path="/analytics" element={<Analytics />} />
        <Route path="/engagement" element={<Engagement />} />
        <Route path="/leads" element={<LeadMapping />} />
        <Route path="/monitor" element={<Monitoring />} />
        <Route path="/rankings" element={<Rankings />} />
        <Route path="/pages" element={<Pages />} />
        <Route path="/technical" element={<Technical />} />
        <Route path="/pagespeed" element={<PageSpeed />} />
        <Route path="/google-ads" element={<GoogleAds />} />
        <Route path="/meta-ads" element={<MetaAds />} />
        <Route path="/instagram" element={<Instagram />} />
        <Route path="/content" element={<Content />} />
        <Route path="/ai" element={<Geo />} />
        <Route path="/competitors" element={<Competitors />} />
        <Route path="/tasks" element={<Tasks />} />
        <Route path="/integrations" element={<Integrations />} />
        <Route path="/connections" element={<Connections />} />
        {isSuperadmin && <Route path="/clients" element={<Clients />} />}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </ErrorBoundary>
    </Shell>
  )
}
