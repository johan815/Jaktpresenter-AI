import crypto from 'crypto';
import { supabase } from '../db/client.js';

const APP_ID = process.env.META_APP_ID;
const APP_SECRET = process.env.META_APP_SECRET;
const REDIRECT_URI = process.env.META_REDIRECT_URI;
const GRAPH = 'https://graph.facebook.com/v19.0';

const pendingNonces = new Set();

// GET /api/meta/auth  →  redirect to Meta consent screen
export function handleAuthStart(req, res) {
  if (!APP_ID || !REDIRECT_URI) {
    return res.status(500).json({ error: 'META_APP_ID and META_REDIRECT_URI must be set in .env' });
  }

  const nonce = crypto.randomBytes(16).toString('hex');
  pendingNonces.add(nonce);
  setTimeout(() => pendingNonces.delete(nonce), 10 * 60 * 1000);

  const url = new URL('https://www.facebook.com/v19.0/dialog/oauth');
  url.searchParams.set('client_id', APP_ID);
  url.searchParams.set('redirect_uri', REDIRECT_URI);
  url.searchParams.set('state', nonce);
  url.searchParams.set('scope', [
    'pages_show_list',
    'pages_read_engagement',
    'instagram_basic',
    'ads_read',
    'business_management',
  ].join(','));

  res.redirect(url.toString());
}

// GET /api/meta/auth/callback  →  exchange code, get long-lived token, save to Supabase
export async function handleAuthCallback(req, res) {
  const { code, state, error: oauthError } = req.query;

  if (oauthError) {
    return res.status(400).json({ error: `Meta OAuth error: ${oauthError}` });
  }

  if (!pendingNonces.has(state)) {
    return res.status(403).json({ error: 'Invalid or expired state parameter.' });
  }
  pendingNonces.delete(state);

  // 1. Exchange code for short-lived token
  let shortLivedToken;
  try {
    const tokenUrl = new URL(`${GRAPH}/oauth/access_token`);
    tokenUrl.searchParams.set('client_id', APP_ID);
    tokenUrl.searchParams.set('redirect_uri', REDIRECT_URI);
    tokenUrl.searchParams.set('client_secret', APP_SECRET);
    tokenUrl.searchParams.set('code', code);

    const tokenRes = await fetch(tokenUrl.toString());
    const tokenJson = await tokenRes.json();
    if (tokenJson.error) throw new Error(tokenJson.error.message);
    shortLivedToken = tokenJson.access_token;
  } catch (err) {
    return res.status(500).json({ error: `Token exchange failed: ${err.message}` });
  }

  // 2. Exchange for long-lived token (~60 days)
  let longLivedToken;
  try {
    const llUrl = new URL(`${GRAPH}/oauth/access_token`);
    llUrl.searchParams.set('grant_type', 'fb_exchange_token');
    llUrl.searchParams.set('client_id', APP_ID);
    llUrl.searchParams.set('client_secret', APP_SECRET);
    llUrl.searchParams.set('fb_exchange_token', shortLivedToken);

    const llRes = await fetch(llUrl.toString());
    const llJson = await llRes.json();
    if (llJson.error) throw new Error(llJson.error.message);
    longLivedToken = llJson.access_token;
  } catch (err) {
    return res.status(500).json({ error: `Long-lived token exchange failed: ${err.message}` });
  }

  // 3. Save to Supabase config
  const { error } = await supabase.from('config').upsert(
    { key: 'meta_access_token', value: longLivedToken },
    { onConflict: 'key' }
  );
  if (error) {
    return res.status(500).json({ error: `Failed to save token: ${error.message}` });
  }

  console.log('[meta-oauth] Long-lived access token saved to Supabase config.');
  res.send(`
    <html><body style="font-family:sans-serif;padding:2rem">
      <h2>Meta Ads ansluten!</h2>
      <p>Access token sparat (giltigt ~60 dagar). Du kan stanga det har fonstret.</p>
      <p><a href="http://localhost:5173">Ga till dashboard</a></p>
    </body></html>
  `);
}
