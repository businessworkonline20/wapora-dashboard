// Wapora Dashboard backend (Vercel serverless, Node).
// Handles the Google OAuth flow, a Google API proxy, and clean
// "not configured" responses for everything else so the frontend
// never hits a 404. Secrets come only from environment variables.

const CLIENT_ID     = process.env.GOOGLE_CLIENT_ID     || '53781590503-tl5nprqmpteald91lcdisgvjs6prd999.apps.googleusercontent.com';
const CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || '';
const SUPABASE_URL  = process.env.SUPABASE_URL         || 'https://mvfjctnkceegnaryqcfm.supabase.co';
const SERVICE_KEY   = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const APP_URL       = process.env.APP_URL              || 'https://dashboard.wapora.in';
const REDIRECT_URI  = process.env.OAUTH_REDIRECT       || (APP_URL + '/api/oauth/callback');
const SCOPES        = 'https://www.googleapis.com/auth/analytics.readonly https://www.googleapis.com/auth/webmasters.readonly';
const ALLOWED_HOSTS = ['analyticsdata.googleapis.com','analyticsadmin.googleapis.com','searchconsole.googleapis.com','www.googleapis.com','pagespeedonline.googleapis.com'];

// --- Instagram (Instagram API with Instagram Login) ---
// Client connects with their Instagram Professional account directly. No Facebook Page needed.
const IG_APP_ID     = process.env.META_APP_ID || process.env.INSTAGRAM_APP_ID || '';
const IG_APP_SECRET = process.env.META_APP_SECRET || process.env.INSTAGRAM_APP_SECRET || '';
const IG_REDIRECT   = process.env.INSTAGRAM_REDIRECT || (APP_URL + '/api/instagram/callback');
const IG_SCOPES     = 'instagram_business_basic,instagram_business_manage_insights';

const SB_HEADERS = { apikey: SERVICE_KEY, Authorization: 'Bearer ' + SERVICE_KEY, 'Content-Type': 'application/json' };

async function cfgGet(key){
  const r = await fetch(`${SUPABASE_URL}/rest/v1/app_config?id=eq.${encodeURIComponent(key)}&select=data`, { headers: SB_HEADERS });
  if(!r.ok) throw new Error('Token store read failed (' + r.status + ')');
  const rows = await r.json();
  return rows[0] ? rows[0].data : null;
}
async function cfgSet(key, data){
  const r = await fetch(`${SUPABASE_URL}/rest/v1/app_config`, {
    method: 'POST',
    headers: { ...SB_HEADERS, Prefer: 'resolution=merge-duplicates' },
    body: JSON.stringify({ id: key, data })
  });
  if(!r.ok) throw new Error('Token store write failed (' + r.status + ')');
}
async function cfgDel(key){
  await fetch(`${SUPABASE_URL}/rest/v1/app_config?id=eq.${encodeURIComponent(key)}`, { method: 'DELETE', headers: SB_HEADERS });
}

async function getAccessToken(){
  const t = await cfgGet('google');
  if(!t || !t.refresh_token) return null;
  if(t.access_token && t.expiry && Date.now() < t.expiry - 60000) return t.access_token;
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: CLIENT_ID, client_secret: CLIENT_SECRET, refresh_token: t.refresh_token, grant_type: 'refresh_token' })
  });
  const j = await r.json();
  if(!r.ok || !j.access_token) throw new Error(j.error_description || j.error || 'Google token refresh failed');
  const data = { refresh_token: t.refresh_token, access_token: j.access_token, expiry: Date.now() + (j.expires_in || 3600) * 1000 };
  await cfgSet('google', data);
  return j.access_token;
}

async function getIgToken(){
  const t = await cfgGet('instagram');
  if(!t || !t.access_token) return null;
  // Long-lived IG tokens last 60 days; refresh when within 7 days of expiry.
  if(t.expiry && Date.now() > t.expiry - 7*24*3600*1000){
    const r = await fetch('https://graph.instagram.com/refresh_access_token?' + new URLSearchParams({
      grant_type: 'ig_refresh_token', access_token: t.access_token
    }));
    const j = await r.json();
    if(r.ok && j.access_token){
      const data = { ...t, access_token: j.access_token, expiry: Date.now() + (j.expires_in || 5184000) * 1000 };
      await cfgSet('instagram', data);
      return j.access_token;
    }
  }
  return t.access_token;
}

async function readBody(req){
  if(req.body && typeof req.body === 'object') return req.body;
  if(typeof req.body === 'string'){ try { return JSON.parse(req.body); } catch { return {}; } }
  return await new Promise(resolve => { let b=''; req.on('data', c => b += c); req.on('end', () => { try { resolve(b ? JSON.parse(b) : {}); } catch { resolve({}); } }); });
}

module.exports = async (req, res) => {
  const u = new URL(req.url, 'https://x');
  const path = (u.searchParams.get('route') || u.pathname.replace(/^\/api\//, '')).replace(/\/+$/, '');
  const send = (status, obj) => { res.statusCode = status; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(obj)); };

  try {
    if(path === 'oauth/status'){
      let connected = false;
      try { const t = await cfgGet('google'); connected = !!(t && t.refresh_token); } catch {}
      const error = !CLIENT_SECRET ? 'Server is missing GOOGLE_CLIENT_SECRET'
                  : !SERVICE_KEY   ? 'Server is missing SUPABASE_SERVICE_ROLE_KEY' : '';
      return send(200, { configured: !!CLIENT_SECRET && !!SERVICE_KEY, clientId: CLIENT_ID, connected, error });
    }

    if(path === 'oauth/start'){
      await readBody(req);
      const state = Math.random().toString(36).slice(2) + Date.now().toString(36);
      res.setHeader('Set-Cookie', `oauthstate=${state}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600`);
      const authUrl = 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
        client_id: CLIENT_ID, redirect_uri: REDIRECT_URI, response_type: 'code',
        scope: SCOPES, access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true', state
      });
      return send(200, { url: authUrl });
    }

    if(path === 'oauth/callback'){
      const code = u.searchParams.get('code');
      const state = u.searchParams.get('state');
      const m = (req.headers.cookie || '').match(/oauthstate=([^;]+)/);
      const redirect = (ok) => { res.statusCode = 302; res.setHeader('Location', APP_URL + '/?oauth=' + (ok ? 'success' : 'error')); res.end(); };
      if(!code || !state || !m || m[1] !== state) return redirect(false);
      const r = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ code, client_id: CLIENT_ID, client_secret: CLIENT_SECRET, redirect_uri: REDIRECT_URI, grant_type: 'authorization_code' })
      });
      const j = await r.json();
      if(!r.ok || !j.refresh_token) return redirect(false);
      await cfgSet('google', { refresh_token: j.refresh_token, access_token: j.access_token, expiry: Date.now() + (j.expires_in || 3600) * 1000 });
      return redirect(true);
    }

    if(path === 'oauth/disconnect'){ await cfgDel('google'); return send(200, { ok: true }); }

    if(path === 'google'){
      const body = await readBody(req);
      const target = body.url;
      let host; try { host = new URL(target).host; } catch { return send(400, { error: 'Invalid URL' }); }
      if(!ALLOWED_HOSTS.includes(host)) return send(400, { error: 'Host not allowed' });
      const token = await getAccessToken();
      if(!token) return send(401, { error: 'Not connected to Google. Click Connect Google in settings.' });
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

    // --- Instagram (Instagram API with Instagram Login) ---
    if(path === 'instagram/status'){
      let connected = false, username = '', account_type = '';
      try { const t = await cfgGet('instagram'); if(t && t.access_token){ connected = true; username = t.username || ''; account_type = t.account_type || ''; } } catch {}
      const error = !IG_APP_ID     ? 'Server is missing META_APP_ID'
                  : !IG_APP_SECRET ? 'Server is missing META_APP_SECRET'
                  : !SERVICE_KEY   ? 'Server is missing SUPABASE_SERVICE_ROLE_KEY' : '';
      return send(200, { configured: !!IG_APP_ID && !!IG_APP_SECRET && !!SERVICE_KEY, connected, username, account_type, error });
    }

    if(path === 'instagram/start'){
      await readBody(req);
      if(!IG_APP_ID) return send(200, { error: 'Instagram app not configured yet.' });
      const state = Math.random().toString(36).slice(2) + Date.now().toString(36);
      res.setHeader('Set-Cookie', `igstate=${state}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600`);
      const authUrl = 'https://www.instagram.com/oauth/authorize?' + new URLSearchParams({
        client_id: IG_APP_ID, redirect_uri: IG_REDIRECT, response_type: 'code',
        scope: IG_SCOPES, state
      });
      return send(200, { url: authUrl });
    }

    if(path === 'instagram/callback'){
      const code = u.searchParams.get('code');
      const state = u.searchParams.get('state');
      const m = (req.headers.cookie || '').match(/igstate=([^;]+)/);
      const redirect = (ok) => { res.statusCode = 302; res.setHeader('Location', APP_URL + '/?ig=' + (ok ? 'success' : 'error')); res.end(); };
      if(!code || !state || !m || m[1] !== state) return redirect(false);
      // 1) short-lived token
      const tr = await fetch('https://api.instagram.com/oauth/access_token', {
        method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ client_id: IG_APP_ID, client_secret: IG_APP_SECRET, grant_type: 'authorization_code', redirect_uri: IG_REDIRECT, code: code.replace(/#_$/, '') })
      });
      const tj = await tr.json();
      if(!tr.ok || !tj.access_token) return redirect(false);
      // 2) exchange for long-lived (60-day) token
      const lr = await fetch('https://graph.instagram.com/access_token?' + new URLSearchParams({
        grant_type: 'ig_exchange_token', client_secret: IG_APP_SECRET, access_token: tj.access_token
      }));
      const lj = await lr.json();
      const token = (lr.ok && lj.access_token) ? lj.access_token : tj.access_token;
      const expiry = Date.now() + ((lr.ok && lj.expires_in) ? lj.expires_in : 3600) * 1000;
      // 3) fetch profile
      let username = '', account_type = '', user_id = tj.user_id || '';
      try {
        const pr = await fetch('https://graph.instagram.com/me?' + new URLSearchParams({ fields: 'user_id,username,account_type', access_token: token }));
        const pj = await pr.json();
        if(pr.ok){ username = pj.username || ''; account_type = pj.account_type || ''; user_id = pj.user_id || user_id; }
      } catch {}
      await cfgSet('instagram', { access_token: token, expiry, user_id, username, account_type });
      return redirect(true);
    }

    if(path === 'instagram/disconnect'){ await cfgDel('instagram'); return send(200, { ok: true }); }

    if(path === 'instagram/report'){
      const token = await getIgToken();
      if(!token) return send(401, { error: 'Not connected to Instagram. Click Connect Instagram.' });
      const t = await cfgGet('instagram');
      const uid = t && t.user_id;
      if(!uid) return send(400, { error: 'Instagram user id missing; reconnect.' });
      const out = {};
      try {
        const pr = await fetch('https://graph.instagram.com/' + uid + '?' + new URLSearchParams({ fields: 'username,account_type,followers_count,media_count,follows_count', access_token: token }));
        out.profile = await pr.json();
      } catch(e){ out.profile = { error: String(e) }; }
      try {
        const ir = await fetch('https://graph.instagram.com/' + uid + '/insights?' + new URLSearchParams({ metric: 'reach,profile_views,accounts_engaged,total_interactions', period: 'day', metric_type: 'total_value', access_token: token }));
        out.insights = await ir.json();
      } catch(e){ out.insights = { error: String(e) }; }
      return send(200, out);
    }

    if(path === 'psi/status')      return send(200, { configured: true, managed: false });
    if(path === 'monitor/history') return send(200, []);
    if(path === 'inspections')     return send(200, {});

    return send(200, { ok: true, status: 'not_configured', rows: [] });
  } catch (e) {
    return send(500, { error: e.message || 'Server error' });
  }
};
