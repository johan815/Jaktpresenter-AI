import crypto from 'crypto';
import { supabase } from '../db/client.js';

const CLIENT_ID = process.env.SHOPIFY_CLIENT_ID;
const CLIENT_SECRET = process.env.SHOPIFY_CLIENT_SECRET;
const SHOP = process.env.SHOPIFY_SHOP;
const SCOPES = process.env.SHOPIFY_SCOPES ?? 'read_orders,read_customers,read_products';
const REDIRECT_URI = process.env.SHOPIFY_REDIRECT_URI;

// In-memory nonce store (single-process; fine for internal tool)
const pendingNonces = new Set();

// ---------------------------------------------------------------------------
// GET /api/shopify/auth  →  redirect to Shopify consent screen
// ---------------------------------------------------------------------------
export function handleAuthStart(req, res) {
  if (!CLIENT_ID || !SHOP || !REDIRECT_URI) {
    return res.status(500).json({
      error: 'SHOPIFY_CLIENT_ID, SHOPIFY_SHOP and SHOPIFY_REDIRECT_URI must be set in .env',
    });
  }

  const nonce = crypto.randomBytes(16).toString('hex');
  pendingNonces.add(nonce);

  // Expire nonce after 10 minutes
  setTimeout(() => pendingNonces.delete(nonce), 10 * 60 * 1000);

  const authUrl = new URL(`https://${SHOP}/admin/oauth/authorize`);
  authUrl.searchParams.set('client_id', CLIENT_ID);
  authUrl.searchParams.set('scope', SCOPES);
  authUrl.searchParams.set('redirect_uri', REDIRECT_URI);
  authUrl.searchParams.set('state', nonce);

  res.redirect(authUrl.toString());
}

// ---------------------------------------------------------------------------
// GET /api/shopify/auth/callback  →  exchange code for token, save to Supabase
// ---------------------------------------------------------------------------
export async function handleAuthCallback(req, res) {
  const { code, state, hmac, shop } = req.query;

  // 1. Validate state/nonce
  if (!pendingNonces.has(state)) {
    return res.status(403).json({ error: 'Invalid or expired state parameter.' });
  }
  pendingNonces.delete(state);

  // 2. Validate HMAC signature from Shopify
  const params = { ...req.query };
  delete params.hmac;
  delete params.signature; // legacy field, ignore
  const message = Object.keys(params)
    .sort()
    .map(k => `${k}=${params[k]}`)
    .join('&');
  const digest = crypto.createHmac('sha256', CLIENT_SECRET).update(message).digest('hex');
  if (digest !== hmac) {
    return res.status(403).json({ error: 'HMAC validation failed.' });
  }

  // 3. Exchange code for access token
  let accessToken;
  try {
    const tokenRes = await fetch(`https://${shop}/admin/oauth/access_token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ client_id: CLIENT_ID, client_secret: CLIENT_SECRET, code }),
    });
    if (!tokenRes.ok) {
      const text = await tokenRes.text();
      throw new Error(`Token exchange failed: ${tokenRes.status} ${text}`);
    }
    const json = await tokenRes.json();
    accessToken = json.access_token;
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }

  // 4. Store token in Supabase config table
  const { error } = await supabase.from('config').upsert(
    { key: 'shopify_access_token', value: accessToken },
    { onConflict: 'key' }
  );
  if (error) {
    return res.status(500).json({ error: `Failed to save token: ${error.message}` });
  }

  console.log('[shopify-oauth] Access token saved to Supabase config.');
  res.send(`
    <html><body style="font-family:sans-serif;padding:2rem">
      <h2>Shopify ansluten!</h2>
      <p>Access token sparat. Du kan stanga det har fonstret.</p>
      <p><a href="http://localhost:5173">Ga till dashboard</a></p>
    </body></html>
  `);
}
