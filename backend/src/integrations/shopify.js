import { supabase } from '../db/client.js';

const SHOP = process.env.SHOPIFY_SHOP;
const API_VERSION = '2024-01';
const BASE = `https://${SHOP}/admin/api/${API_VERSION}`;

// ---------------------------------------------------------------------------
// Token management — stored in Supabase config table after OAuth
// ---------------------------------------------------------------------------

let cachedToken = null;

async function getAccessToken() {
  if (cachedToken) return cachedToken;

  const { data, error } = await supabase
    .from('config')
    .select('value')
    .eq('key', 'shopify_access_token')
    .single();

  if (error || !data) {
    throw new Error(
      'Shopify access token not found. Complete OAuth first: GET /api/shopify/auth'
    );
  }

  cachedToken = data.value;
  return cachedToken;
}

// Call this after OAuth to bust the in-memory cache
export function clearTokenCache() {
  cachedToken = null;
}

// ---------------------------------------------------------------------------
// HTTP helper
// ---------------------------------------------------------------------------

async function shopifyFetch(path, params = {}) {
  const token = await getAccessToken();
  const url = new URL(`${BASE}${path}`);
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));

  const res = await fetch(url.toString(), {
    headers: {
      'X-Shopify-Access-Token': token,
      'Content-Type': 'application/json',
    },
  });

  if (!res.ok) {
    // Token might be revoked — clear cache so next call retries from DB
    if (res.status === 401) clearTokenCache();
    const text = await res.text();
    throw new Error(`Shopify ${path} → ${res.status}: ${text}`);
  }

  const data = await res.json();
  const link = res.headers.get('link') || '';
  const nextCursor = parseLinkHeader(link);
  return { data, nextCursor };
}

function parseLinkHeader(link) {
  const match = link.match(/<[^>]*[?&]page_info=([^&>]+)[^>]*>;\s*rel="next"/);
  return match ? match[1] : null;
}

// ---------------------------------------------------------------------------
// Paginated fetchers
// ---------------------------------------------------------------------------

async function fetchAllOrders(days = 90) {
  const createdAtMin = new Date(Date.now() - days * 86400_000).toISOString();
  const orders = [];
  let pageInfo = null;

  do {
    const params = pageInfo
      ? { limit: 250, page_info: pageInfo }
      : { limit: 250, status: 'any', created_at_min: createdAtMin, financial_status: 'paid' };

    const { data, nextCursor } = await shopifyFetch('/orders.json', params);
    orders.push(...(data.orders ?? []));
    pageInfo = nextCursor;
  } while (pageInfo);

  return orders;
}

async function fetchAllCustomers() {
  const customers = [];
  let pageInfo = null;

  do {
    const params = pageInfo ? { limit: 250, page_info: pageInfo } : { limit: 250 };
    const { data, nextCursor } = await shopifyFetch('/customers.json', params);
    customers.push(...(data.customers ?? []));
    pageInfo = nextCursor;
  } while (pageInfo);

  return customers;
}

async function fetchProducts() {
  const products = [];
  let pageInfo = null;

  do {
    const params = pageInfo ? { limit: 250, page_info: pageInfo } : { limit: 250 };
    const { data, nextCursor } = await shopifyFetch('/products.json', params);
    products.push(...(data.products ?? []));
    pageInfo = nextCursor;
  } while (pageInfo);

  return products;
}

// ---------------------------------------------------------------------------
// Calculations
// ---------------------------------------------------------------------------

function calcDailyStats(orders) {
  const byDate = {};
  for (const order of orders) {
    const date = order.created_at.slice(0, 10);
    const revenue = parseFloat(order.total_price ?? 0);
    if (!byDate[date]) byDate[date] = { revenue: 0, orders: 0 };
    byDate[date].revenue += revenue;
    byDate[date].orders += 1;
  }
  return Object.entries(byDate).map(([date, { revenue, orders }]) => ({
    date,
    revenue: Math.round(revenue * 100) / 100,
    orders,
    aov: orders > 0 ? Math.round((revenue / orders) * 100) / 100 : 0,
    source: 'shopify',
  }));
}

function calcTopProducts(orders, n = 5) {
  const productSales = {};
  for (const order of orders) {
    for (const item of order.line_items ?? []) {
      const id = String(item.product_id);
      if (!productSales[id]) {
        productSales[id] = { product_id: id, title: item.title, quantity: 0, revenue: 0 };
      }
      productSales[id].quantity += item.quantity;
      productSales[id].revenue += parseFloat(item.price) * item.quantity;
    }
  }
  return Object.values(productSales)
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, n)
    .map((p, rank) => ({ ...p, rank: rank + 1, revenue: Math.round(p.revenue * 100) / 100 }));
}

function calcRepeatPurchaseRate(customers) {
  const total = customers.length;
  if (total === 0) return 0;
  const repeats = customers.filter(c => (c.orders_count ?? 0) > 1).length;
  return Math.round((repeats / total) * 10000) / 100;
}

// ---------------------------------------------------------------------------
// Supabase savers
// ---------------------------------------------------------------------------

async function saveDailyRevenue(rows) {
  for (const row of rows) {
    const { error } = await supabase.from('daily_revenue').upsert(row, { onConflict: 'date' });
    if (error) console.error('[shopify] daily_revenue upsert error:', error.message);
  }
}

async function saveTopProducts(topProducts, date) {
  for (const p of topProducts) {
    const { error } = await supabase.from('channel_data').upsert(
      { platform: 'shopify', metric: `top_product_rank_${p.rank}`, value: p.revenue, date, raw: p },
      { onConflict: 'id' }
    );
    if (error) console.error('[shopify] channel_data upsert error:', error.message);
  }
}

async function saveRepeatRate(rate, date) {
  const { error } = await supabase.from('channel_data').insert({
    platform: 'shopify',
    metric: 'repeat_purchase_rate',
    value: rate,
    date,
    raw: { rate_pct: rate },
  });
  if (error) console.error('[shopify] repeat_rate insert error:', error.message);
}

async function logAgent({ action, input, output, status = 'ok', durationMs }) {
  await supabase.from('agent_log').insert({
    agent: 'shopify-sync',
    action,
    input: typeof input === 'string' ? input : JSON.stringify(input),
    output: typeof output === 'string' ? output : JSON.stringify(output),
    status,
    duration_ms: durationMs,
  });
}

// ---------------------------------------------------------------------------
// Main sync
// ---------------------------------------------------------------------------

export async function syncShopify({ days = 90 } = {}) {
  if (!SHOP) throw new Error('SHOPIFY_SHOP must be set in .env');

  const t0 = Date.now();
  const today = new Date().toISOString().slice(0, 10);
  const summary = {};

  try {
    console.log('[shopify] Fetching orders…');
    const orders = await fetchAllOrders(days);
    summary.orders_fetched = orders.length;

    console.log('[shopify] Fetching customers…');
    const customers = await fetchAllCustomers();
    summary.customers_fetched = customers.length;

    console.log('[shopify] Fetching products…');
    const products = await fetchProducts();
    summary.products_fetched = products.length;

    const dailyStats = calcDailyStats(orders);
    const topProducts = calcTopProducts(orders);
    const repeatRate = calcRepeatPurchaseRate(customers);

    summary.daily_rows = dailyStats.length;
    summary.top_products = topProducts;
    summary.repeat_purchase_rate_pct = repeatRate;

    await saveDailyRevenue(dailyStats);
    await saveTopProducts(topProducts, today);
    await saveRepeatRate(repeatRate, today);

    const durationMs = Date.now() - t0;
    await logAgent({ action: `sync:${days}d`, input: { days, shop: SHOP }, output: summary, durationMs });

    console.log('[shopify] Sync complete:', summary);
    return summary;
  } catch (err) {
    const durationMs = Date.now() - t0;
    await logAgent({
      action: `sync:${days}d`, input: { days, shop: SHOP },
      output: err.message, status: 'error', durationMs,
    });
    throw err;
  }
}

// ---------------------------------------------------------------------------
// Getters (reads from Supabase cache — for agents/dashboard)
// ---------------------------------------------------------------------------

export async function getRevenueStats({ days = 30 } = {}) {
  const since = new Date(Date.now() - days * 86400_000).toISOString().slice(0, 10);
  const { data, error } = await supabase
    .from('daily_revenue')
    .select('*')
    .gte('date', since)
    .eq('source', 'shopify')
    .order('date', { ascending: false });
  if (error) throw new Error(error.message);

  const totalRevenue = data.reduce((s, r) => s + parseFloat(r.revenue), 0);
  const totalOrders = data.reduce((s, r) => s + r.orders, 0);
  return {
    period_days: days,
    total_revenue: Math.round(totalRevenue * 100) / 100,
    total_orders: totalOrders,
    aov: totalOrders > 0 ? Math.round((totalRevenue / totalOrders) * 100) / 100 : 0,
    daily: data,
  };
}

export async function getTopProducts({ date } = {}) {
  const targetDate = date ?? new Date().toISOString().slice(0, 10);
  const { data, error } = await supabase
    .from('channel_data')
    .select('*')
    .eq('platform', 'shopify')
    .like('metric', 'top_product_rank_%')
    .eq('date', targetDate)
    .order('metric');
  if (error) throw new Error(error.message);
  return data.map(r => r.raw);
}
