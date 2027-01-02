// Wapora Marketing Suite backend (Vercel serverless, Node).
// Per-brand OAuth + API proxy. Each brand connects its own Google / Instagram
// account; tokens live in public.connection_secrets (service-role only) keyed
// to that brand's row in public.connections. The browser never sees a token.
//
// Auth model:
//  - oauth/start and the data proxies require the caller's Supabase access token
//    (Authorization: Bearer <token>) and verify the caller may touch the brand
//    (RLS is enforced by querying with the caller's own token).
//  - oauth/callback has no auth header (it is a redirect from Google), so it
//    trusts the brand_id stored in the HttpOnly cookie that start set AFTER the
//    access check. State (random) is matched against its cookie to stop CSRF.

const CLIENT_ID     = process.env.GOOGLE_CLIENT_ID     || '53781590503-tl5nprqmpteald91lcdisgvjs6prd999.apps.googleusercontent.com';
const CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || '';
const SUPABASE_URL  = process.env.SUPABASE_URL         || 'https://mvfjctnkceegnaryqcfm.supabase.co';
const SERVICE_KEY   = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const ANON_KEY      = process.env.SUPABASE_ANON_KEY    || 'sb_publishable_JUoZ1HKaaWNuCYMwf5irSQ_1blBtJ6u';
const APP_URL       = process.env.APP_URL              || 'https://dashboard.wapora.in';
const REDIRECT_URI  = process.env.OAUTH_REDIRECT       || (APP_URL + '/api/oauth/callback');
const SCOPES        = 'https://www.googleapis.com/auth/analytics.readonly https://www.googleapis.com/auth/webmasters.readonly https://www.googleapis.com/auth/adwords';
const ADS_DEV_TOKEN = process.env.GOOGLE_ADS_DEVELOPER_TOKEN || '';
const ADS_LOGIN_CID = (process.env.GOOGLE_ADS_LOGIN_CUSTOMER_ID || '').replace(/-/g, '');
const ADS_API       = 'https://googleads.googleapis.com/v18';
const ALLOWED_HOSTS = ['analyticsdata.googleapis.com','analyticsadmin.googleapis.com','searchconsole.googleapis.com','www.googleapis.com','pagespeedonline.googleapis.com'];

// --- Instagram (Unified login = Facebook Login for Business, read-only) ---
// Standalone "Wapora Social" app: its own Facebook app id + config_id, no META_* fallback.
// Meta retired plain Instagram Login for new apps; Unified login uses the FB Login for
// Business flow (config_id) and reads IG business accounts via the Graph API.
const IG_APP_ID     = process.env.INSTAGRAM_APP_ID || '';
const IG_APP_SECRET = process.env.INSTAGRAM_APP_SECRET || '';
const IG_REDIRECT   = process.env.INSTAGRAM_REDIRECT || (APP_URL + '/api/instagram/callback');
const IG_SCOPES     = 'instagram_basic,pages_show_list,pages_read_engagement,instagram_manage_insights';
const IG_LOGIN_CONFIG_ID = process.env.INSTAGRAM_LOGIN_CONFIG_ID || '';

// --- Meta Ads (Facebook Login, Marketing API, read-only) ---
const META_APP_ID     = process.env.META_APP_ID || '';
const META_APP_SECRET = process.env.META_APP_SECRET || '';
const META_REDIRECT   = process.env.META_REDIRECT || (APP_URL + '/api/meta/callback');
const META_SCOPES     = 'ads_read';
const META_LOGIN_CONFIG_ID = process.env.META_LOGIN_CONFIG_ID || '';

// --- Facebook Page (organic, its own standalone app, read-only) ---
const FB_APP_ID     = process.env.FACEBOOK_APP_ID || '';
const FB_APP_SECRET = process.env.FACEBOOK_APP_SECRET || '';
const FB_REDIRECT   = process.env.FACEBOOK_REDIRECT || (APP_URL + '/api/facebook/callback');
const FB_SCOPES     = 'pages_show_list,pages_read_engagement,read_insights';
const FB_LOGIN_CONFIG_ID = process.env.FACEBOOK_LOGIN_CONFIG_ID || '';
const GRAPH           = 'https://graph.facebook.com/v21.0';

const SVC = { apikey: SERVICE_KEY, Authorization: 'Bearer ' + SERVICE_KEY, 'Content-Type': 'application/json' };

// ---------- auth + access helpers ----------
async function getUser(req){
  const h = req.headers.authorization || req.headers.Authorization || '';
  const m = h.match(/^Bearer\s+(.+)$/i);
  if(!m) return null;
  const token = m[1];
  try {
    const r = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: ANON_KEY, Authorization: 'Bearer ' + token } });
    if(!r.ok) return null;
    const user = await r.json();
    return user && user.id ? { id: user.id, token } : null;
  } catch { return null; }
}
// Returns true only if the brand row is visible to this user under RLS.
async function userCanAccessBrand(userToken, brandId){
  if(!brandId) return false;
  const r = await fetch(`${SUPABASE_URL}/rest/v1/brands?id=eq.${encodeURIComponent(brandId)}&select=id`, {
    headers: { apikey: ANON_KEY, Authorization: 'Bearer ' + userToken }
  });
  if(!r.ok) return false;
  const rows = await r.json();
  return Array.isArray(rows) && rows.length > 0;
}

// ---------- connections + secrets (service role) ----------
async function getConnection(brandId, provider){
  const r = await fetch(`${SUPABASE_URL}/rest/v1/connections?brand_id=eq.${brandId}&provider=eq.${provider}&select=*`, { headers: SVC });
  if(!r.ok) throw new Error('connections read failed (' + r.status + ')');
  const rows = await r.json();
  return rows[0] || null;
}
async function upsertConnection(brandId, provider, fields){
  const row = { brand_id: brandId, provider, updated_at: new Date().toISOString(), ...fields };
  const r = await fetch(`${SUPABASE_URL}/rest/v1/connections?on_conflict=brand_id,provider`, {
    method: 'POST',
    headers: { ...SVC, Prefer: 'resolution=merge-duplicates,return=representation' },
    body: JSON.stringify(row)
  });
  if(!r.ok) throw new Error('connection upsert failed (' + r.status + '): ' + (await r.text()));
  const rows = await r.json();
  return rows[0];
}
async function getSecret(connectionId){
  const r = await fetch(`${SUPABASE_URL}/rest/v1/connection_secrets?connection_id=eq.${connectionId}&select=data`, { headers: SVC });
  if(!r.ok) throw new Error('secret read failed (' + r.status + ')');
  const rows = await r.json();
  return rows[0] ? rows[0].data : null;
}
async function setSecret(connectionId, data){
  const r = await fetch(`${SUPABASE_URL}/rest/v1/connection_secrets?on_conflict=connection_id`, {
    method: 'POST',
    headers: { ...SVC, Prefer: 'resolution=merge-duplicates' },
    body: JSON.stringify({ connection_id: connectionId, data, updated_at: new Date().toISOString() })
  });
  if(!r.ok) throw new Error('secret write failed (' + r.status + ')');
}

// ---------- token refreshers ----------
async function googleTokenFor(brandId){
  const conn = await getConnection(brandId, 'google');
  if(!conn) return null;
  const t = await getSecret(conn.id);
  if(!t || !t.refresh_token) return null;
  if(t.access_token && t.expiry && Date.now() < t.expiry - 60000) return t.access_token;
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: CLIENT_ID, client_secret: CLIENT_SECRET, refresh_token: t.refresh_token, grant_type: 'refresh_token' })
  });
  const j = await r.json();
  if(!r.ok || !j.access_token) throw new Error(j.error_description || j.error || 'Google token refresh failed');
  await setSecret(conn.id, { refresh_token: t.refresh_token, access_token: j.access_token, expiry: Date.now() + (j.expires_in || 3600) * 1000 });
  return j.access_token;
}
async function igTokenFor(brandId){
  // Unified login returns a long-lived Facebook token (not an ig_refresh_token),
  // so just hand back what we stored, like the Meta/Facebook connectors.
  const conn = await getConnection(brandId, 'instagram');
  if(!conn) return { token: null, conn: null };
  const t = await getSecret(conn.id);
  if(!t || !t.access_token) return { token: null, conn };
  return { token: t.access_token, conn, expiry: t.expiry };
}
async function metaTokenFor(brandId){
  const conn = await getConnection(brandId, 'meta');
  if(!conn) return { token: null, conn: null };
  const t = await getSecret(conn.id);
  if(!t || !t.access_token) return { token: null, conn };
  return { token: t.access_token, conn, expiry: t.expiry };
}
async function fbTokenFor(brandId){
  const conn = await getConnection(brandId, 'facebook');
  if(!conn) return { token: null, conn: null };
  const t = await getSecret(conn.id);
  if(!t || !t.access_token) return { token: null, conn };
  return { token: t.access_token, conn, expiry: t.expiry };
}
function adsErr(j){
  const e = Array.isArray(j) ? (j[0] && j[0].error) : (j && j.error);
  if(e && e.message) return e.message;
  if(e && e.details) return JSON.stringify(e.details).slice(0, 300);
  try { return JSON.stringify(j).slice(0, 300); } catch { return 'Google Ads API error'; }
}

async function readBody(req){
  if(req.body && typeof req.body === 'object') return req.body;
  if(typeof req.body === 'string'){ try { return JSON.parse(req.body); } catch { return {}; } }
  return await new Promise(resolve => { let b=''; req.on('data', c => b += c); req.on('end', () => { try { resolve(b ? JSON.parse(b) : {}); } catch { resolve({}); } }); });
}

// SSRF guard: reject URLs that point at internal / private / metadata hosts.
// Used for the endpoints that fetch a user-supplied URL server-side.
function isBlockedHost(parsed){
  const h = (parsed.hostname || '').toLowerCase().replace(/^\[|\]$/g, '');
  if(!h) return true;
  if(h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.internal') || h.endsWith('.local')) return true;
  if(h === 'metadata.google.internal') return true;
  if(/^(127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(h)) return true;
  if(/^172\.(1[6-9]|2\d|3[01])\./.test(h)) return true;                 // 172.16.0.0–172.31.255.255
  if(h === '::1' || h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe80') || h.startsWith('::ffff:')) return true;
  return false;
}

module.exports = async (req, res) => {
  const u = new URL(req.url, 'https://x');
  const path = (u.searchParams.get('route') || u.pathname.replace(/^\/api\//, '')).replace(/\/+$/, '');
  const send = (status, obj) => { res.statusCode = status; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(obj)); };

  try {
    // ===================== GOOGLE =====================
    if(path === 'oauth/start'){
      const body = await readBody(req);
      const brandId = body.brand_id || u.searchParams.get('brand');
      if(!CLIENT_SECRET) return send(500, { error: 'Server is missing GOOGLE_CLIENT_SECRET' });
      const user = await getUser(req);
      if(!user) return send(401, { error: 'Sign in again to connect.' });
      if(!(await userCanAccessBrand(user.token, brandId))) return send(403, { error: 'No access to this brand.' });
      const state = Math.random().toString(36).slice(2) + Date.now().toString(36);
      res.setHeader('Set-Cookie', [
        `oauthstate=${state}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600`,
        `oauthbrand=${brandId}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600`
      ]);
      const authUrl = 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
        client_id: CLIENT_ID, redirect_uri: REDIRECT_URI, response_type: 'code',
        scope: SCOPES, access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true', state
      });
      return send(200, { url: authUrl });
    }

    if(path === 'oauth/callback'){
      const code = u.searchParams.get('code');
      const state = u.searchParams.get('state');
      const cookies = req.headers.cookie || '';
      const sm = cookies.match(/oauthstate=([^;]+)/);
      const bm = cookies.match(/oauthbrand=([^;]+)/);
      const brandId = bm && bm[1];
      const redirect = (ok, brand) => { res.statusCode = 302; res.setHeader('Location', APP_URL + '/connections?oauth=' + (ok ? 'success' : 'error') + (brand ? '&brand=' + brand : '')); res.end(); };
      if(!code || !state || !sm || sm[1] !== state || !brandId) return redirect(false);
      const r = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ code, client_id: CLIENT_ID, client_secret: CLIENT_SECRET, redirect_uri: REDIRECT_URI, grant_type: 'authorization_code' })
      });
      const j = await r.json();
      if(!r.ok || !j.refresh_token) return redirect(false, brandId);
      const conn = await upsertConnection(brandId, 'google', { status: 'connected', account_label: 'Google Analytics + Search Console' });
      await setSecret(conn.id, { refresh_token: j.refresh_token, access_token: j.access_token, expiry: Date.now() + (j.expires_in || 3600) * 1000 });
      return redirect(true, brandId);
    }

    if(path === 'google'){
      const body = await readBody(req);
      const brandId = body.brand_id;
      const user = await getUser(req);
      if(!user) return send(401, { error: 'Sign in again.' });
      if(!(await userCanAccessBrand(user.token, brandId))) return send(403, { error: 'No access to this brand.' });
      const target = body.url;
      let host; try { host = new URL(target).host; } catch { return send(400, { error: 'Invalid URL' }); }
      if(!ALLOWED_HOSTS.includes(host)) return send(400, { error: 'Host not allowed' });
      const token = await googleTokenFor(brandId);
      if(!token) return send(401, { error: 'This brand is not connected to Google yet.' });
      const hasBody = body.body !== undefined && body.body !== null;
      const gr = await fetch(target, {
        method: hasBody ? 'POST' : 'GET',
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: hasBody ? JSON.stringify(body.body) : undefined
      });
      const text = await gr.text();
      let j; try { j = JSON.parse(text); } catch { j = { raw: text }; }
      if(!gr.ok) return send(gr.status, { error: (j.error && j.error.message) || j.error_description || ('Google API error ' + gr.status) });
      return send(200, j);
    }

    // ===================== INSTAGRAM =====================
    if(path === 'instagram/start'){
      const body = await readBody(req);
      const brandId = body.brand_id || u.searchParams.get('brand');
      if(!IG_APP_ID || !IG_APP_SECRET) return send(200, { error: 'Instagram app not configured yet. Add INSTAGRAM_APP_ID and INSTAGRAM_APP_SECRET.' });
      const user = await getUser(req);
      if(!user) return send(401, { error: 'Sign in again to connect.' });
      if(!(await userCanAccessBrand(user.token, brandId))) return send(403, { error: 'No access to this brand.' });
      const state = Math.random().toString(36).slice(2) + Date.now().toString(36);
      res.setHeader('Set-Cookie', [
        `igstate=${state}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600`,
        `igbrand=${brandId}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600`
      ]);
      // Unified login uses Facebook Login for Business (config_id defines the permissions);
      // fall back to scope-based login only if no config id is set.
      const p = { client_id: IG_APP_ID, redirect_uri: IG_REDIRECT, response_type: 'code', state };
      if(IG_LOGIN_CONFIG_ID) p.config_id = IG_LOGIN_CONFIG_ID; else p.scope = IG_SCOPES;
      const authUrl = 'https://www.facebook.com/v21.0/dialog/oauth?' + new URLSearchParams(p);
      return send(200, { url: authUrl });
    }

    if(path === 'instagram/callback'){
      const code = u.searchParams.get('code');
      const state = u.searchParams.get('state');
      const cookies = req.headers.cookie || '';
      const sm = cookies.match(/igstate=([^;]+)/);
      const bm = cookies.match(/igbrand=([^;]+)/);
      const brandId = bm && bm[1];
      const redirect = (ok, brand) => { res.statusCode = 302; res.setHeader('Location', APP_URL + '/connections?ig=' + (ok ? 'success' : 'error') + (brand ? '&brand=' + brand : '')); res.end(); };
      if(!code || !state || !sm || sm[1] !== state || !brandId) return redirect(false);
      const tr = await fetch(GRAPH + '/oauth/access_token?' + new URLSearchParams({ client_id: IG_APP_ID, client_secret: IG_APP_SECRET, redirect_uri: IG_REDIRECT, code }));
      const tj = await tr.json();
      if(!tr.ok || !tj.access_token) return redirect(false, brandId);
      const lr = await fetch(GRAPH + '/oauth/access_token?' + new URLSearchParams({ grant_type: 'fb_exchange_token', client_id: IG_APP_ID, client_secret: IG_APP_SECRET, fb_exchange_token: tj.access_token }));
      const lj = await lr.json();
      const token = (lr.ok && lj.access_token) ? lj.access_token : tj.access_token;
      const expiry = Date.now() + ((lr.ok && lj.expires_in) ? lj.expires_in : 5184000) * 1000;
      // Resolve the Instagram business account linked to one of the user's Pages.
      let ig_id = '', username = '', account_type = 'BUSINESS', accounts = [];
      try {
        const pr = await fetch(GRAPH + '/me/accounts?' + new URLSearchParams({ fields: 'id,name,instagram_business_account{id,username,followers_count}', limit: '100', access_token: token }));
        const pj = await pr.json();
        if(pr.ok && Array.isArray(pj.data)){
          for(const pg of pj.data){
            const ig = pg.instagram_business_account;
            if(ig && ig.id) accounts.push({ ig_id: ig.id, username: ig.username || '', page: pg.name || '', followers: ig.followers_count || 0 });
          }
        }
      } catch {}
      if(accounts[0]){ ig_id = accounts[0].ig_id; username = accounts[0].username; }
      const conn = await upsertConnection(brandId, 'instagram', { status: 'connected', account_label: username ? '@' + username : 'Instagram', config: { username, account_type, user_id: ig_id, accounts, selected: ig_id || null } });
      await setSecret(conn.id, { access_token: token, expiry, user_id: ig_id, username, account_type });
      return redirect(true, brandId);
    }

    if(path === 'instagram/report'){
      const body = await readBody(req);
      const brandId = body.brand_id || u.searchParams.get('brand');
      const user = await getUser(req);
      if(!user) return send(401, { error: 'Sign in again.' });
      if(!(await userCanAccessBrand(user.token, brandId))) return send(403, { error: 'No access to this brand.' });
      const { token, conn } = await igTokenFor(brandId);
      if(!token) return send(401, { error: 'This brand is not connected to Instagram yet.' });
      const uid = body.ig_id || (conn && conn.config && conn.config.user_id);
      if(!uid) return send(400, { error: 'No Instagram business account linked; reconnect.' });
      const out = {};
      try {
        const pr = await fetch(GRAPH + '/' + uid + '?' + new URLSearchParams({ fields: 'username,followers_count,media_count,follows_count', access_token: token }));
        out.profile = await pr.json();
      } catch(e){ out.profile = { error: String(e) }; }
      try {
        const ir = await fetch(GRAPH + '/' + uid + '/insights?' + new URLSearchParams({ metric: 'reach,profile_views,accounts_engaged,total_interactions', period: 'day', metric_type: 'total_value', access_token: token }));
        out.insights = await ir.json();
      } catch(e){ out.insights = { error: String(e) }; }
      return send(200, out);
    }

    // ===================== META ADS (Facebook Login, Marketing API, read-only) =====================
    if(path === 'meta/start'){
      const body = await readBody(req);
      const brandId = body.brand_id || u.searchParams.get('brand');
      if(!META_APP_ID || !META_APP_SECRET) return send(200, { error: 'Meta app not configured yet. Add META_APP_ID and META_APP_SECRET.' });
      const user = await getUser(req);
      if(!user) return send(401, { error: 'Sign in again to connect.' });
      if(!(await userCanAccessBrand(user.token, brandId))) return send(403, { error: 'No access to this brand.' });
      const state = Math.random().toString(36).slice(2) + Date.now().toString(36);
      res.setHeader('Set-Cookie', [
        `metastate=${state}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600`,
        `metabrand=${brandId}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600`
      ]);
      // Facebook Login for Business uses config_id (the config defines the permissions);
      // fall back to scope-based login if no config id is set.
      const p = { client_id: META_APP_ID, redirect_uri: META_REDIRECT, response_type: 'code', state };
      if(META_LOGIN_CONFIG_ID) p.config_id = META_LOGIN_CONFIG_ID; else p.scope = META_SCOPES;
      const authUrl = 'https://www.facebook.com/v21.0/dialog/oauth?' + new URLSearchParams(p);
      return send(200, { url: authUrl });
    }

    if(path === 'meta/callback'){
      const code = u.searchParams.get('code');
      const state = u.searchParams.get('state');
      const cookies = req.headers.cookie || '';
      const sm = cookies.match(/metastate=([^;]+)/);
      const bm = cookies.match(/metabrand=([^;]+)/);
      const brandId = bm && bm[1];
      const redirect = (ok, brand) => { res.statusCode = 302; res.setHeader('Location', APP_URL + '/connections?meta=' + (ok ? 'success' : 'error') + (brand ? '&brand=' + brand : '')); res.end(); };
      if(!code || !state || !sm || sm[1] !== state || !brandId) return redirect(false);
      const tr = await fetch(GRAPH + '/oauth/access_token?' + new URLSearchParams({ client_id: META_APP_ID, client_secret: META_APP_SECRET, redirect_uri: META_REDIRECT, code }));
      const tj = await tr.json();
      if(!tr.ok || !tj.access_token) return redirect(false, brandId);
      const lr = await fetch(GRAPH + '/oauth/access_token?' + new URLSearchParams({ grant_type: 'fb_exchange_token', client_id: META_APP_ID, client_secret: META_APP_SECRET, fb_exchange_token: tj.access_token }));
      const lj = await lr.json();
      const token = (lr.ok && lj.access_token) ? lj.access_token : tj.access_token;
      const expiry = Date.now() + ((lr.ok && lj.expires_in) ? lj.expires_in : 5184000) * 1000;
      let accounts = [];
      try {
        const ar = await fetch(GRAPH + '/me/adaccounts?' + new URLSearchParams({ fields: 'account_id,name,currency,account_status', limit: '200', access_token: token }));
        const aj = await ar.json();
        if(ar.ok && Array.isArray(aj.data)) accounts = aj.data.map(a => ({ id: a.id, account_id: a.account_id, name: a.name || a.account_id, currency: a.currency || '', status: a.account_status }));
      } catch {}
      const conn = await upsertConnection(brandId, 'meta', { status: 'connected', account_label: accounts[0]?.name || 'Meta Ads', config: { accounts, selected_account: accounts[0]?.id || null } });
      await setSecret(conn.id, { access_token: token, expiry });
      return redirect(true, brandId);
    }

    if(path === 'meta/accounts'){
      const body = await readBody(req);
      const brandId = body.brand_id;
      const user = await getUser(req);
      if(!user) return send(401, { error: 'Sign in again.' });
      if(!(await userCanAccessBrand(user.token, brandId))) return send(403, { error: 'No access to this brand.' });
      const { token } = await metaTokenFor(brandId);
      if(!token) return send(401, { error: 'This brand is not connected to Meta yet.' });
      const ar = await fetch(GRAPH + '/me/adaccounts?' + new URLSearchParams({ fields: 'account_id,name,currency,account_status', limit: '200', access_token: token }));
      const aj = await ar.json();
      if(!ar.ok) return send(ar.status, { error: (aj.error && aj.error.message) || 'Meta API error' });
      const accounts = (aj.data || []).map(a => ({ id: a.id, account_id: a.account_id, name: a.name || a.account_id, currency: a.currency || '', status: a.account_status }));
      return send(200, { accounts });
    }

    if(path === 'meta/insights'){
      const body = await readBody(req);
      const brandId = body.brand_id;
      const user = await getUser(req);
      if(!user) return send(401, { error: 'Sign in again.' });
      if(!(await userCanAccessBrand(user.token, brandId))) return send(403, { error: 'No access to this brand.' });
      const { token } = await metaTokenFor(brandId);
      if(!token) return send(401, { error: 'This brand is not connected to Meta yet.' });
      const acct = body.account_id;
      if(!acct) return send(400, { error: 'No ad account selected.' });
      const level = ['account','campaign','adset','ad'].includes(body.level) ? body.level : 'campaign';
      const params = new URLSearchParams({
        level,
        fields: 'campaign_name,spend,impressions,reach,clicks,ctr,cpc,cpm,actions',
        time_range: JSON.stringify({ since: body.since, until: body.until }),
        limit: '200', access_token: token
      });
      const ir = await fetch(GRAPH + '/' + acct + '/insights?' + params);
      const ij = await ir.json();
      if(!ir.ok) return send(ir.status, { error: (ij.error && ij.error.message) || 'Meta insights error' });
      const RESULT = /lead|purchase|complete_registration|contact|submit_application|schedule|subscribe/i;
      const rows = (ij.data || []).map(r => ({
        campaign: r.campaign_name || acct,
        spend: +r.spend || 0, impressions: +r.impressions || 0, reach: +r.reach || 0,
        clicks: +r.clicks || 0, ctr: +r.ctr || 0, cpc: +r.cpc || 0, cpm: +r.cpm || 0,
        results: (r.actions || []).reduce((n, a) => RESULT.test(a.action_type) ? n + (+a.value || 0) : n, 0)
      }));
      return send(200, { rows });
    }

    // ===================== FACEBOOK PAGE (organic, standalone app, read-only) =====================
    if(path === 'facebook/start'){
      const body = await readBody(req);
      const brandId = body.brand_id || u.searchParams.get('brand');
      if(!FB_APP_ID || !FB_APP_SECRET) return send(200, { error: 'Facebook app not configured yet. Add FACEBOOK_APP_ID and FACEBOOK_APP_SECRET.' });
      const user = await getUser(req);
      if(!user) return send(401, { error: 'Sign in again to connect.' });
      if(!(await userCanAccessBrand(user.token, brandId))) return send(403, { error: 'No access to this brand.' });
      const state = Math.random().toString(36).slice(2) + Date.now().toString(36);
      res.setHeader('Set-Cookie', [
        `fbstate=${state}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600`,
        `fbbrand=${brandId}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600`
      ]);
      const p = { client_id: FB_APP_ID, redirect_uri: FB_REDIRECT, response_type: 'code', state };
      if(FB_LOGIN_CONFIG_ID) p.config_id = FB_LOGIN_CONFIG_ID; else p.scope = FB_SCOPES;
      const authUrl = 'https://www.facebook.com/v21.0/dialog/oauth?' + new URLSearchParams(p);
      return send(200, { url: authUrl });
    }

    if(path === 'facebook/callback'){
      const code = u.searchParams.get('code');
      const state = u.searchParams.get('state');
      const cookies = req.headers.cookie || '';
      const sm = cookies.match(/fbstate=([^;]+)/);
      const bm = cookies.match(/fbbrand=([^;]+)/);
      const brandId = bm && bm[1];
      const redirect = (ok, brand) => { res.statusCode = 302; res.setHeader('Location', APP_URL + '/connections?facebook=' + (ok ? 'success' : 'error') + (brand ? '&brand=' + brand : '')); res.end(); };
      if(!code || !state || !sm || sm[1] !== state || !brandId) return redirect(false);
      const tr = await fetch(GRAPH + '/oauth/access_token?' + new URLSearchParams({ client_id: FB_APP_ID, client_secret: FB_APP_SECRET, redirect_uri: FB_REDIRECT, code }));
      const tj = await tr.json();
      if(!tr.ok || !tj.access_token) return redirect(false, brandId);
      const lr = await fetch(GRAPH + '/oauth/access_token?' + new URLSearchParams({ grant_type: 'fb_exchange_token', client_id: FB_APP_ID, client_secret: FB_APP_SECRET, fb_exchange_token: tj.access_token }));
      const lj = await lr.json();
      const token = (lr.ok && lj.access_token) ? lj.access_token : tj.access_token;
      const expiry = Date.now() + ((lr.ok && lj.expires_in) ? lj.expires_in : 5184000) * 1000;
      let pages = [];
      try {
        const pr = await fetch(GRAPH + '/me/accounts?' + new URLSearchParams({ fields: 'id,name,category,followers_count,fan_count', limit: '100', access_token: token }));
        const pj = await pr.json();
        if(pr.ok && Array.isArray(pj.data)) pages = pj.data.map(p => ({ id: p.id, name: p.name || p.id, category: p.category || '', followers: p.followers_count || p.fan_count || 0 }));
      } catch {}
      const conn = await upsertConnection(brandId, 'facebook', { status: 'connected', account_label: pages[0]?.name || 'Facebook', config: { pages, selected_page: pages[0]?.id || null } });
      await setSecret(conn.id, { access_token: token, expiry });
      return redirect(true, brandId);
    }

    // ===================== GOOGLE ADS (reuses the brand's Google OAuth + a developer token) =====================
    if(path === 'googleads/customers'){
      const body = await readBody(req);
      const brandId = body.brand_id;
      const user = await getUser(req);
      if(!user) return send(401, { error: 'Sign in again.' });
      if(!(await userCanAccessBrand(user.token, brandId))) return send(403, { error: 'No access to this brand.' });
      if(!ADS_DEV_TOKEN) return send(200, { error: 'Google Ads developer token not configured. Add GOOGLE_ADS_DEVELOPER_TOKEN.' });
      let token;
      try { token = await googleTokenFor(brandId); } catch(e){ return send(401, { error: String(e.message || e) }); }
      if(!token) return send(401, { error: 'This brand is not connected to Google yet.' });
      const headers = { Authorization: 'Bearer ' + token, 'developer-token': ADS_DEV_TOKEN, 'Content-Type': 'application/json' };
      if(ADS_LOGIN_CID) headers['login-customer-id'] = ADS_LOGIN_CID;
      const lr = await fetch(ADS_API + '/customers:listAccessibleCustomers', { headers });
      const lj = await lr.json();
      if(!lr.ok) return send(lr.status, { error: adsErr(lj) });
      const ids = (lj.resourceNames || []).map(r => r.split('/')[1]);
      const accounts = [];
      for(const id of ids.slice(0, 50)){
        let name = id, currency = '';
        try {
          const sr = await fetch(ADS_API + '/customers/' + id + '/googleAds:search', {
            method: 'POST',
            headers: { ...headers, 'login-customer-id': ADS_LOGIN_CID || id },
            body: JSON.stringify({ query: 'SELECT customer.descriptive_name, customer.currency_code FROM customer LIMIT 1' })
          });
          const sj = await sr.json();
          const c = sj.results && sj.results[0] && sj.results[0].customer;
          if(c){ name = c.descriptiveName || id; currency = c.currencyCode || ''; }
        } catch {}
        accounts.push({ id, name, currency });
      }
      return send(200, { accounts });
    }

    if(path === 'googleads/insights'){
      const body = await readBody(req);
      const brandId = body.brand_id;
      const user = await getUser(req);
      if(!user) return send(401, { error: 'Sign in again.' });
      if(!(await userCanAccessBrand(user.token, brandId))) return send(403, { error: 'No access to this brand.' });
      if(!ADS_DEV_TOKEN) return send(200, { error: 'Google Ads developer token not configured.' });
      const cid = (body.customer_id || '').replace(/-/g, '');
      if(!cid) return send(400, { error: 'No Google Ads account selected.' });
      let token;
      try { token = await googleTokenFor(brandId); } catch(e){ return send(401, { error: String(e.message || e) }); }
      if(!token) return send(401, { error: 'This brand is not connected to Google yet.' });
      const headers = { Authorization: 'Bearer ' + token, 'developer-token': ADS_DEV_TOKEN, 'login-customer-id': ADS_LOGIN_CID || cid, 'Content-Type': 'application/json' };
      const q = `SELECT campaign.name, metrics.cost_micros, metrics.impressions, metrics.clicks, metrics.conversions, metrics.conversions_value FROM campaign WHERE segments.date BETWEEN '${body.since}' AND '${body.until}'`;
      const sr = await fetch(ADS_API + '/customers/' + cid + '/googleAds:searchStream', { method: 'POST', headers, body: JSON.stringify({ query: q }) });
      const sj = await sr.json();
      if(!sr.ok) return send(sr.status, { error: adsErr(sj) });
      const batches = Array.isArray(sj) ? sj : [sj];
      const agg = {};
      for(const b of batches){
        for(const row of (b.results || [])){
          const name = (row.campaign && row.campaign.name) || '(unknown)';
          const m = row.metrics || {};
          const a = agg[name] || (agg[name] = { campaign: name, cost: 0, impressions: 0, clicks: 0, conversions: 0, convValue: 0 });
          a.cost += (+m.costMicros || 0) / 1e6;
          a.impressions += +m.impressions || 0;
          a.clicks += +m.clicks || 0;
          a.conversions += +m.conversions || 0;
          a.convValue += +m.conversionsValue || 0;
        }
      }
      const rows = Object.values(agg).map(a => ({ ...a, ctr: a.impressions ? a.clicks / a.impressions : 0, cpc: a.clicks ? a.cost / a.clicks : 0 }));
      return send(200, { rows });
    }

    // ===================== PageSpeed (no OAuth; public API, optional key) =====================
    if(path === 'speed'){
      const body = await readBody(req);
      const user = await getUser(req);
      if(!user) return send(401, { error: 'Sign in again.' });
      let target; try { target = new URL(body.url); } catch { return send(400, { error: 'Enter a valid URL (including https://).' }); }
      if(!/^https?:$/.test(target.protocol)) return send(400, { error: 'URL must be http(s).' });
      const strategy = body.strategy === 'desktop' ? 'desktop' : 'mobile';
      const key = process.env.PAGESPEED_API_KEY || '';
      const api = 'https://www.googleapis.com/pagespeedonline/v5/runPagespeed?' + new URLSearchParams({
        url: target.toString(), strategy, ...(key ? { key } : {}),
        category: 'performance'
      }) + '&category=seo&category=accessibility&category=best-practices';
      const r = await fetch(api);
      const j = await r.json();
      if(!r.ok) return send(r.status, { error: (j.error && j.error.message) || 'PageSpeed error ' + r.status });
      const lh = j.lighthouseResult || {};
      const cat = lh.categories || {}; const au = lh.audits || {};
      const score = (c) => (c && typeof c.score === 'number' ? Math.round(c.score * 100) : null);
      const dv = (k) => (au[k] ? au[k].displayValue || null : null);
      const opps = Object.values(au)
        .filter(a => a.details && a.details.type === 'opportunity' && a.score !== 1 && (a.numericValue || 0) > 0)
        .sort((a,b)=> (b.numericValue||0)-(a.numericValue||0)).slice(0,6)
        .map(a => ({ title: a.title, value: a.displayValue || '' }));
      return send(200, {
        strategy, url: target.toString(), fetchTime: lh.fetchTime || null,
        score: { performance: score(cat.performance), seo: score(cat.seo), accessibility: score(cat.accessibility), bestPractices: score(cat['best-practices']) },
        metrics: { lcp: dv('largest-contentful-paint'), tbt: dv('total-blocking-time'), cls: dv('cumulative-layout-shift'), fcp: dv('first-contentful-paint'), si: dv('speed-index') },
        opportunities: opps
      });
    }

    // ===================== Technical SEO audit (fetch public HTML) =====================
    if(path === 'audit'){
      const body = await readBody(req);
      const user = await getUser(req);
      if(!user) return send(401, { error: 'Sign in again.' });
      let target; try { target = new URL(body.url); } catch { return send(400, { error: 'Enter a valid URL (including https://).' }); }
      if(!/^https?:$/.test(target.protocol)) return send(400, { error: 'URL must be http(s).' });
      if(isBlockedHost(target)) return send(400, { error: 'That address is not allowed.' });
      let r; try {
        r = await fetch(target.toString(), { redirect: 'follow', headers: { 'User-Agent': 'WaporaBot/1.0 (+site audit)' } });
      } catch(e){ return send(502, { error: 'Could not reach the page.' }); }
      const html = await r.text();
      const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" };
      const decodeEntities = (s) => s
        .replace(/&#x([0-9a-f]+);/gi, (_, h) => { try { return String.fromCodePoint(parseInt(h, 16)); } catch { return _; } })
        .replace(/&#(\d+);/g, (_, d) => { try { return String.fromCodePoint(parseInt(d, 10)); } catch { return _; } })
        .replace(/&(amp|lt|gt|quot|apos|nbsp|#39);/gi, (_, n) => NAMED[n.toLowerCase()] ?? _);
      const pick = (re) => { const m = html.match(re); return m ? decodeEntities(m[1].trim()) : null; };
      const title = pick(/<title[^>]*>([\s\S]*?)<\/title>/i);
      const metaDesc = pick(/<meta[^>]+name=["']description["'][^>]+content=["']([\s\S]*?)["']/i);
      const canonical = pick(/<link[^>]+rel=["']canonical["'][^>]+href=["']([\s\S]*?)["']/i);
      const robots = pick(/<meta[^>]+name=["']robots["'][^>]+content=["']([\s\S]*?)["']/i);
      const h1s = (html.match(/<h1[\s>]/gi) || []).length;
      const jsonld = (html.match(/<script[^>]+application\/ld\+json/gi) || []).length;
      const host = target.host;
      const links = [...html.matchAll(/<a[^>]+href=["']([^"'#]+)["']/gi)].map(m => m[1]);
      let internal = 0, external = 0;
      for(const href of links){
        try { const u = new URL(href, target); if(u.host === host) internal++; else if(/^https?:$/.test(u.protocol)) external++; } catch {}
      }
      return send(200, {
        url: r.url || target.toString(), status: r.status,
        title, titleLength: title ? title.length : 0,
        metaDescription: metaDesc, metaDescriptionLength: metaDesc ? metaDesc.length : 0,
        canonical, robots, h1Count: h1s, jsonLdBlocks: jsonld,
        internalLinks: internal, externalLinks: external, totalLinks: links.length
      });
    }

    // ===================== sitemap count (monitoring) =====================
    if(path === 'sitemap'){
      const body = await readBody(req);
      const user = await getUser(req);
      if(!user) return send(401, { error: 'Sign in again.' });
      let base; try { base = new URL(body.url); } catch { return send(400, { error: 'Enter a valid site URL.' }); }
      if(!/^https?:$/.test(base.protocol) || isBlockedHost(base)) return send(400, { error: 'That address is not allowed.' });
      const candidate = body.url.replace(/\/+$/, '') + '/sitemap.xml';
      let r; try { r = await fetch(candidate, { headers: { 'User-Agent': 'WaporaBot/1.0' } }); } catch { return send(502, { error: 'Could not fetch sitemap.' }); }
      if(!r.ok) return send(200, { found: false, status: r.status, count: 0, sitemapUrl: candidate, urls: [] });
      const xml = await r.text();
      const extract = (x) => (x.match(/<loc>\s*([^<\s]+)\s*<\/loc>/gi) || []).map(m => m.replace(/<\/?loc>/gi, '').trim());
      const isIndex = /<sitemapindex/i.test(xml);
      let urls = [];
      if(isIndex){
        const children = extract(xml).slice(0, 15); // follow child sitemaps (cap)
        for(const child of children){
          if(urls.length >= 5000) break;
          let cu; try { cu = new URL(child); } catch { continue; }
          if(!/^https?:$/.test(cu.protocol) || isBlockedHost(cu)) continue;
          try { const cr = await fetch(cu.toString(), { headers: { 'User-Agent': 'WaporaBot/1.0' } }); if(cr.ok) urls = urls.concat(extract(await cr.text())); } catch {}
        }
      } else {
        urls = extract(xml);
      }
      // de-dupe + cap
      urls = Array.from(new Set(urls)).slice(0, 5000);
      return send(200, { found: true, status: r.status, sitemapUrl: candidate, count: urls.length, isIndex, urls });
    }

    // ===================== misc =====================
    if(path === 'health') return send(200, { ok: true, service: 'wapora-suite', google: !!CLIENT_SECRET, instagram: !!(IG_APP_ID && IG_APP_SECRET), meta: !!(META_APP_ID && META_APP_SECRET), facebook: !!(FB_APP_ID && FB_APP_SECRET), googleads: !!ADS_DEV_TOKEN, store: !!SERVICE_KEY });

    return send(200, { ok: true, status: 'not_configured', rows: [] });
  } catch (e) {
    return send(500, { error: e.message || 'Server error' });
  }
};
