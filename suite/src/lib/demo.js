// Demo mode. OFF by default. When ON, every data call returns representative
// sample data and a persistent "Demo data" banner shows. Never mixed with real
// data silently: toggling reloads, and real connections are ignored while on.
const KEY = 'wapora_demo'
export function isDemo() { try { return localStorage.getItem(KEY) === '1' } catch { return false } }
export function setDemo(v) { try { localStorage.setItem(KEY, v ? '1' : '0') } catch {}; location.reload() }

// ---- helpers ----
function lastDates(n) {
  const end = new Date(); end.setDate(end.getDate() - 3)
  const out = []
  for (let i = n - 1; i >= 0; i--) { const d = new Date(end); d.setDate(d.getDate() - i); out.push(d.toISOString().slice(0, 10)) }
  return out
}
const wave = (i, base, amp) => Math.round(base + amp * (0.5 + 0.5 * Math.sin(i / 3)) + (i % 5) * 2)

export const DEMO = {
  brands: [
    { id: 'demo-acme', name: 'Acme Retail', website: 'https://acme.example', workspace_id: 'demo-ws' },
    { id: 'demo-fresh', name: 'FreshKart', website: 'https://freshkart.example', workspace_id: 'demo-ws' },
  ],
  conn: { id: 'demo-conn', provider: 'google', status: 'connected', account_label: 'Demo Google account',
    config: { ga4_property: 'DEMO', gsc_site: 'sc-domain:acme.example', lead_events: ['generate_lead', 'contact_form'] } },
  metaConn: { id: 'demo-meta', provider: 'meta', status: 'connected', account_label: 'Acme Retail Ads',
    config: { accounts: [{ id: 'act_1001', account_id: '1001', name: 'Acme Retail Ads', currency: 'INR', status: 1 }], selected_account: 'act_1001' }, updated_at: new Date().toISOString() },
  connections: [
    { id: 'c1', provider: 'google', status: 'connected', account_label: 'Google Analytics + Search Console', config: {}, updated_at: new Date().toISOString() },
    { id: 'c2', provider: 'instagram', status: 'connected', account_label: '@acme.retail', config: { username: 'acme.retail' }, updated_at: new Date().toISOString() },
  ],
  gscTotals: () => ({ clicks: 12840, impressions: 184210, ctr: 0.0697, position: 8.4 }),
  gscByDate: () => lastDates(28).map((date, i) => ({ date, clicks: wave(i, 350, 180), impressions: wave(i, 5200, 2600), ctr: 0.066, position: 8.3 })),
  gscTopQueries: () => ([
    ['grocery delivery bangalore', 1204, 18320, 0.0657, 7.2], ['online kirana store', 642, 9110, 0.0705, 11.4],
    ['acme retail offers', 512, 6240, 0.082, 4.1], ['same day grocery delivery', 388, 7720, 0.0503, 14.8],
    ['fresh vegetables online', 331, 5980, 0.0554, 9.6], ['acme pricing', 231, 2980, 0.0775, 5.1],
    ['monthly grocery plan', 188, 4410, 0.0426, 17.2], ['best grocery app india', 142, 6100, 0.0233, 23.5],
  ].map(([query, clicks, impressions, ctr, position]) => ({ query, clicks, impressions, ctr, position }))),
  gscPages: () => ([
    ['https://acme.example/', 3820, 54200, 0.0705, 6.1], ['https://acme.example/offers', 1640, 21900, 0.0749, 5.4],
    ['https://acme.example/vegetables', 980, 17300, 0.0566, 9.8], ['https://acme.example/plans', 610, 9400, 0.0649, 7.7],
    ['https://acme.example/bangalore', 420, 8800, 0.0477, 12.3], ['https://acme.example/about', 110, 3200, 0.0344, 18.9],
  ].map(([page, clicks, impressions, ctr, position]) => ({ page, clicks, impressions, ctr, position }))),
  gscQueryPage: () => DEMO.gscTopQueries().map((q, i) => ({ ...q, page: DEMO.gscPages()[i % 6].page })),
  urlInspect: () => ({ verdict: 'PASS', coverage: 'Submitted and indexed', robots: 'ALLOWED', indexing: 'INDEXING_ALLOWED', lastCrawl: new Date(Date.now() - 2 * 864e5).toISOString(), googleCanonical: null, userCanonical: null }),
  ga4Properties: () => [{ id: 'DEMO', label: 'Acme Retail - GA4', account: 'Acme' }],
  gscSites: () => [{ site: 'sc-domain:acme.example', level: 'siteOwner' }],
  ga4Totals: () => ({ activeUsers: 9320, sessions: 12004, keyEvents: 418, engagementRate: 0.612 }),
  ga4Channels: () => ([['Organic Search', 6120, 240], ['Direct', 2980, 96], ['Paid Search', 1540, 58], ['Organic Social', 820, 14], ['Referral', 410, 8], ['Email', 134, 2]].map(([channel, sessions, keyEvents]) => ({ channel, sessions, keyEvents }))),
  ga4LandingPages: () => DEMO.gscPages().map((p) => ({ page: p.page.replace('https://acme.example', '') || '/', sessions: Math.round(p.clicks * 1.4), activeUsers: Math.round(p.clicks * 1.1) })),
  ga4Campaigns: () => ([
    ['Organic Search', '(organic)', 'google / organic', 6120, 240], ['Direct', '(direct)', '(direct) / (none)', 2980, 96],
    ['Paid Search', 'Brand-IN', 'google / cpc', 1540, 58], ['Paid Search', 'Grocery-Generic', 'google / cpc', 980, 31],
    ['Organic Social', '(organic)', 'instagram / social', 820, 14], ['Referral', '(referral)', 'bing / referral', 410, 8],
    ['Email', 'Dec-Newsletter', 'brevo / email', 134, 12],
  ].map(([channel, campaign, sourceMedium, sessions, keyEvents]) => ({ channel, campaign, sourceMedium, sessions, keyEvents }))),
  ga4Engagement: () => DEMO.gscPages().map((p) => { const views = Math.round(p.clicks * 1.6), users = Math.round(p.clicks * 1.1), dur = views * 48; return { page: p.page.replace('https://acme.example', '') || '/', views, users, duration: dur, perUser: dur / users, perView: dur / views } }),
  ga4EngagementTotals: () => { const views = 18420, users = 9320, dur = views * 51; return { views, users, duration: dur, perUser: dur / users, perView: dur / views } },
  ga4EventNames: () => ([['page_view', 54200], ['session_start', 12004], ['scroll', 8300], ['generate_lead', 412], ['contact_form', 188], ['add_to_cart', 1420], ['view_item', 6100]].map(([event, count]) => ({ event, count }))),
  ga4Leads: () => 600,
  googleAdsCustomers: () => ([{ id: '7620153840', name: 'Acme Retail - Ads', currency: 'INR' }]),
  googleAdsInsights: () => ([
    { campaign: 'Search - Grocery Generic', cost: 61200, impressions: 318000, clicks: 11200, conversions: 540, convValue: 486000, ctr: 0.0352, cpc: 5.46 },
    { campaign: 'Search - Brand', cost: 14800, impressions: 42000, clicks: 6400, conversions: 390, convValue: 702000, ctr: 0.1524, cpc: 2.31 },
    { campaign: 'PMax - Pharmacy', cost: 38600, impressions: 512000, clicks: 7300, conversions: 288, convValue: 324000, ctr: 0.0143, cpc: 5.29 },
    { campaign: 'Display - Remarketing', cost: 9400, impressions: 880000, clicks: 3100, conversions: 64, convValue: 83000, ctr: 0.0035, cpc: 3.03 },
  ]),
  metaAccounts: () => ([{ id: 'act_1001', account_id: '1001', name: 'Acme Retail Ads', currency: 'INR', status: 1 }]),
  metaInsights: (level) => (level === 'account'
    ? [{ campaign: 'Account', spend: 184200, impressions: 1240000, reach: 486000, clicks: 21400, ctr: 1.73, cpc: 8.6, cpm: 148, results: 1320 }]
    : [
        { campaign: 'Grocery - Conversions', spend: 86400, impressions: 540000, reach: 210000, clicks: 9800, ctr: 1.81, cpc: 8.8, cpm: 160, results: 740 },
        { campaign: 'Pharmacy - Leads', spend: 52100, impressions: 361000, reach: 158000, clicks: 6100, ctr: 1.69, cpc: 8.5, cpm: 144, results: 410 },
        { campaign: 'Brand Awareness', spend: 29300, impressions: 248000, reach: 142000, clicks: 3500, ctr: 1.41, cpc: 8.4, cpm: 118, results: 96 },
        { campaign: 'Retargeting - Cart', spend: 16400, impressions: 91000, reach: 38000, clicks: 2000, ctr: 2.2, cpc: 8.2, cpm: 180, results: 74 },
      ]),
  instagramReport: () => ({
    profile: { username: 'acme.retail', followers_count: 18420, media_count: 342, follows_count: 180 },
    insights: { data: [
      { name: 'reach', total_value: { value: 54200 } },
      { name: 'profile_views', total_value: { value: 3120 } },
      { name: 'accounts_engaged', total_value: { value: 4870 } },
      { name: 'total_interactions', total_value: { value: 9260 } },
    ] },
  }),
  pagespeed: (strategy) => ({ strategy, url: 'https://acme.example', fetchTime: new Date().toISOString(),
    score: { performance: strategy === 'desktop' ? 94 : 72, seo: 92, accessibility: 88, bestPractices: 96 },
    metrics: { lcp: strategy === 'desktop' ? '1.4 s' : '2.9 s', tbt: strategy === 'desktop' ? '40 ms' : '220 ms', cls: '0.02', fcp: strategy === 'desktop' ? '0.9 s' : '1.8 s', si: strategy === 'desktop' ? '1.6 s' : '3.4 s' },
    opportunities: [{ title: 'Properly size images', value: 'Est. 0.6 s' }, { title: 'Reduce unused JavaScript', value: 'Est. 0.4 s' }, { title: 'Serve images in next-gen formats', value: 'Est. 0.3 s' }] }),
  audit: () => ({ url: 'https://acme.example', status: 200, title: 'Acme Retail - Online Grocery Delivery in Bangalore', titleLength: 48, metaDescription: 'Order fresh groceries online with same-day delivery across Bangalore. Transparent pricing, no markup.', metaDescriptionLength: 101, canonical: 'https://acme.example/', robots: null, h1Count: 1, jsonLdBlocks: 3, internalLinks: 42, externalLinks: 6, totalLinks: 48 }),
  sitemap: () => ({ found: true, status: 200, sitemapUrl: 'https://acme.example/sitemap.xml', count: 176, isIndex: false }),
  snapshots: () => { const s = new Date(Date.now() - 31 * 864e5).toISOString().slice(0, 10), e = new Date(Date.now() - 3 * 864e5).toISOString().slice(0, 10); return [
    { id: 's1', provider: 'pipeline_crm', start_date: s, end_date: e, currency: 'INR', metrics: { inbound_leads: 320, qualified_leads: 148, won_deals: 42, revenue: 1840000 }, imported_at: new Date().toISOString() },
    { id: 's2', provider: 'linkedin_ads', start_date: s, end_date: e, currency: 'INR', metrics: { impressions: 210000, clicks: 3400, spend: 92000, leads: 88 }, imported_at: new Date().toISOString() },
    { id: 's3', provider: 'other_paid', start_date: s, end_date: e, currency: 'INR', metrics: { impressions: 540000, clicks: 9800, spend: 148000, conversions: 210 }, imported_at: new Date().toISOString() },
  ] },
  records: (kind) => ({
    content: [{ id: 'r1', kind, data: { topic: 'Same-day grocery delivery guide', format: 'Guide', keyword: 'same day grocery delivery', brief: 'Cover delivery windows, coverage areas, and pricing vs competitors.' }, created_at: new Date().toISOString() }],
    competitor: [{ id: 'r2', kind, data: { name: 'BigBasket', url: 'https://bigbasket.com', notes: 'Market leader; strong brand, higher prices.' }, created_at: new Date().toISOString() }],
    geo: [{ id: 'r3', kind, data: { platform: 'ChatGPT', prompt: 'best grocery delivery in Bangalore', mentioned: 'Yes', cited: 'No', notes: 'Listed 3rd after two competitors.' }, created_at: new Date().toISOString() }],
    task: [{ id: 'r4', kind, data: { task: 'Launch festive offers campaign', priority: 'High', status: 'In progress', notes: 'Creatives ready; schedule for weekend.' }, created_at: new Date().toISOString() }],
  }[kind] || []),
  inspections: () => {
    const now = Date.now()
    const rows = [
      ['https://acme.example/', 'both', 'PASS', 'Submitted and indexed'],
      ['https://acme.example/offers', 'sitemap', 'PASS', 'Submitted and indexed'],
      ['https://acme.example/vegetables', 'sitemap', 'PASS', 'Submitted and indexed'],
      ['https://acme.example/plans', 'search', 'NEUTRAL', 'Crawled - currently not indexed'],
      ['https://acme.example/bangalore', 'sitemap', 'NEUTRAL', 'Duplicate, Google chose different canonical than user'],
      ['https://acme.example/about', 'manual', null, null],
    ]
    return rows.map(([url, source, verdict, coverage], i) => ({
      id: 'insp' + i, url, source, verdict, coverage, robots: verdict ? 'ALLOWED' : null,
      last_crawl: verdict ? new Date(now - (i + 2) * 864e5).toISOString() : null,
      checked_at: verdict ? new Date(now - 864e5).toISOString() : null,
    }))
  },
  sitemap_urls: () => DEMO.gscPages().map((p) => p.page).concat(['https://acme.example/contact', 'https://acme.example/faq']),
  adminStats: () => ({ clients: 6, brands: 14, agents: 9 }),
  clientsDetail: () => {
    const c = (name, brands, agents, active, isAdmin) => ({ id: name, name, isAdmin: !!isAdmin, agents, activeNow: active,
      brands: brands.map((b) => ({ id: name + b[0], name: b[0], connections: b[1].map((p) => ({ provider: p, status: 'connected' })) })) })
    const clients = [
      c('Vars Solutions', [['Wapora', ['google', 'instagram']], ['Vars Main', ['google']], ['Vars Blog', []]], 1, 1, true),
      c("Dr. Shetty's Clinic", [['Paediatrics', ['google', 'instagram']], ['Dental', ['google']]], 2, 1),
      c('Cherishnama', [['Events', ['google', 'instagram']], ['Weddings', ['instagram']], ['Corporate', []]], 2, 0),
      c('Grainbro', [['Grainbro', ['google']]], 1, 0),
      c('Nestify', [['Nestify', ['google']], ['Nestify Pro', []]], 1, 0),
      c('Urban Fitness Co', [['Gym', ['google', 'instagram']], ['Classes', ['google']], ['Nutrition', []]], 2, 0),
    ]
    return { clients, totals: { clients: 6, brands: 14, agents: 9, activeNow: 2 }, error: null }
  },
}
