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

    if(path === 'psi/status')      return send(200, { configured: true, managed: false });
    if(path === 'monitor/history') return send(200, []);
    if(path === 'inspections')     return send(200, {});

    return send(200, { ok: true, status: 'not_configured', rows: [] });
  } catch (e) {
    return send(500, { error: e.message || 'Server error' });
  }
};
