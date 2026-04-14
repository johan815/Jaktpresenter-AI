import { supabase } from '../db/client.js';

const APP_ID = process.env.META_APP_ID;
const APP_SECRET = process.env.META_APP_SECRET;
const AD_ACCOUNT_ID = process.env.META_AD_ACCOUNT_ID; // e.g. act_123456789
const GRAPH = 'https://graph.facebook.com/v19.0';

// ---------------------------------------------------------------------------
// Token management
// ---------------------------------------------------------------------------

let cachedToken = null;

async function getAccessToken() {
  if (cachedToken) return cachedToken;

  const { data, error } = await supabase
    .from('config')
    .select('value')
    .eq('key', 'meta_access_token')
    .single();

  if (error || !data) {
    throw new Error(
      'Meta access token not found. Complete OAuth first: GET /api/meta/auth'
    );
  }

  cachedToken = data.value;
  return cachedToken;
}

export function clearMetaTokenCache() {
  cachedToken = null;
}

// ---------------------------------------------------------------------------
// Graph API helper
// ---------------------------------------------------------------------------

async function graphFetch(path, params = {}) {
  const token = await getAccessToken();
  const url = new URL(`${GRAPH}${path}`);
  url.searchParams.set('access_token', token);
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));

  const res = await fetch(url.toString());
  const json = await res.json();

  if (json.error) {
    if (json.error.code === 190) clearMetaTokenCache(); // token expired
    throw new Error(`Meta API ${path} → ${json.error.message}`);
  }

  return json;
}

// Paginate through all pages of a Graph API response
async function graphFetchAll(path, params = {}) {
  const results = [];
  let data = await graphFetch(path, params);
  results.push(...(data.data ?? []));

  while (data.paging?.next) {
    const nextUrl = new URL(data.paging.next);
    // Re-fetch with cursor
    const after = nextUrl.searchParams.get('after');
    data = await graphFetch(path, { ...params, after });
    results.push(...(data.data ?? []));
  }

  return results;
}

// ---------------------------------------------------------------------------
// Fetch campaign insights
// ---------------------------------------------------------------------------

async function fetchCampaignInsights({ datePreset = 'last_30d', since, until } = {}) {
  if (!AD_ACCOUNT_ID) {
    throw new Error('META_AD_ACCOUNT_ID must be set in .env (e.g. act_123456789)');
  }

  const params = {
    level: 'campaign',
    fields: [
      'campaign_id',
      'campaign_name',
      'spend',
      'impressions',
      'clicks',
      'actions',
      'action_values',
      'cpc',
      'cpm',
      'ctr',
    ].join(','),
  };

  if (since && until) {
    params.time_range = JSON.stringify({ since, until });
  } else {
    params.date_preset = datePreset;
  }

  return graphFetchAll(`/${AD_ACCOUNT_ID}/insights`, params);
}

// ---------------------------------------------------------------------------
// Calculations
// ---------------------------------------------------------------------------

function extractActionValue(actions = [], type) {
  const match = actions.find(a => a.action_type === type);
  return match ? parseFloat(match.value ?? 0) : 0;
}

function calcCampaignStats(insights) {
  return insights.map(row => {
    const spend = parseFloat(row.spend ?? 0);
    const impressions = parseInt(row.impressions ?? 0, 10);
    const clicks = parseInt(row.clicks ?? 0, 10);

    const conversions = extractActionValue(row.actions ?? [], 'purchase');
    const purchaseValue = extractActionValue(row.action_values ?? [], 'purchase');
    const roas = spend > 0 ? Math.round((purchaseValue / spend) * 100) / 100 : 0;

    return {
      campaign_id: row.campaign_id,
      campaign_name: row.campaign_name,
      spend: Math.round(spend * 100) / 100,
      impressions,
      clicks,
      conversions,
      purchase_value: Math.round(purchaseValue * 100) / 100,
      roas,
      cpc: parseFloat(row.cpc ?? 0),
      cpm: parseFloat(row.cpm ?? 0),
      ctr: parseFloat(row.ctr ?? 0),
    };
  });
}

function calcTotalRoas(campaigns) {
  const totalSpend = campaigns.reduce((s, c) => s + c.spend, 0);
  const totalRevenue = campaigns.reduce((s, c) => s + c.purchase_value, 0);
  return {
    total_spend: Math.round(totalSpend * 100) / 100,
    total_revenue: Math.round(totalRevenue * 100) / 100,
    total_roas: totalSpend > 0 ? Math.round((totalRevenue / totalSpend) * 100) / 100 : 0,
    total_conversions: campaigns.reduce((s, c) => s + c.conversions, 0),
    total_clicks: campaigns.reduce((s, c) => s + c.clicks, 0),
    total_impressions: campaigns.reduce((s, c) => s + c.impressions, 0),
  };
}

// ---------------------------------------------------------------------------
// Supabase savers
// ---------------------------------------------------------------------------

async function saveCampaignData(campaigns, date) {
  for (const c of campaigns) {
    // One row per metric per campaign per date
    const rows = [
      { metric: 'spend',          value: c.spend },
      { metric: 'impressions',    value: c.impressions },
      { metric: 'clicks',         value: c.clicks },
      { metric: 'conversions',    value: c.conversions },
      { metric: 'purchase_value', value: c.purchase_value },
      { metric: 'roas',           value: c.roas },
    ];

    for (const row of rows) {
      const { error } = await supabase.from('channel_data').insert({
        platform: 'meta',
        metric: `${c.campaign_id}:${row.metric}`,
        value: row.value,
        date,
        raw: c,
      });
      if (error) console.error(`[meta] channel_data insert error (${row.metric}):`, error.message);
    }
  }
}

async function saveTotals(totals, date) {
  const rows = [
    { metric: 'total_spend',       value: totals.total_spend },
    { metric: 'total_roas',        value: totals.total_roas },
    { metric: 'total_conversions', value: totals.total_conversions },
    { metric: 'total_revenue',     value: totals.total_revenue },
    { metric: 'total_clicks',      value: totals.total_clicks },
    { metric: 'total_impressions', value: totals.total_impressions },
  ];

  for (const row of rows) {
    const { error } = await supabase.from('channel_data').insert({
      platform: 'meta',
      metric: row.metric,
      value: row.value,
      date,
      raw: totals,
    });
    if (error) console.error(`[meta] totals insert error (${row.metric}):`, error.message);
  }
}

async function logAgent({ action, input, output, status = 'ok', durationMs }) {
  await supabase.from('agent_log').insert({
    agent: 'meta-sync',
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

export async function syncMeta({ datePreset = 'last_30d', since, until } = {}) {
  const t0 = Date.now();
  const today = new Date().toISOString().slice(0, 10);
  const input = since ? { since, until } : { datePreset };

  try {
    console.log('[meta] Fetching campaign insights…');
    const insights = await fetchCampaignInsights({ datePreset, since, until });
    const campaigns = calcCampaignStats(insights);
    const totals = calcTotalRoas(campaigns);

    await saveCampaignData(campaigns, today);
    await saveTotals(totals, today);

    const summary = { campaigns_synced: campaigns.length, ...totals };
    const durationMs = Date.now() - t0;
    await logAgent({ action: `sync:${datePreset}`, input, output: summary, durationMs });

    console.log('[meta] Sync complete:', summary);
    return { campaigns, totals };
  } catch (err) {
    const durationMs = Date.now() - t0;
    await logAgent({ action: `sync:${datePreset}`, input, output: err.message, status: 'error', durationMs });
    throw err;
  }
}

// ---------------------------------------------------------------------------
// Getter — reads from Supabase cache
// ---------------------------------------------------------------------------

export async function getCampaignStats({ date } = {}) {
  let targetDate = date ?? new Date().toISOString().slice(0, 10);

  // If no date specified, check if today has data; if not, fall back to latest available date
  if (!date) {
    const { data: todayCheck } = await supabase
      .from('channel_data')
      .select('date')
      .eq('platform', 'meta')
      .eq('date', targetDate)
      .limit(1);
    if (!todayCheck || todayCheck.length === 0) {
      const { data: latestRow } = await supabase
        .from('channel_data')
        .select('date')
        .eq('platform', 'meta')
        .order('date', { ascending: false })
        .limit(1);
      if (latestRow && latestRow.length > 0) {
        targetDate = latestRow[0].date;
      }
    }
  }

  const { data, error } = await supabase
    .from('channel_data')
    .select('*')
    .eq('platform', 'meta')
    .eq('date', targetDate)
    .not('metric', 'like', 'total_%');
  if (error) throw new Error(error.message);

  // Reconstruct per-campaign objects from raw field (deduplicate by campaign_id)
  const seen = new Set();
  const campaigns = [];
  for (const row of data) {
    const raw = row.raw;
    if (raw?.campaign_id && !seen.has(raw.campaign_id)) {
      seen.add(raw.campaign_id);
      campaigns.push(raw);
    }
  }

  const { data: totalsData, error: totalsError } = await supabase
    .from('channel_data')
    .select('metric,value')
    .eq('platform', 'meta')
    .eq('date', targetDate)
    .like('metric', 'total_%');
  if (totalsError) throw new Error(totalsError.message);

  const totals = Object.fromEntries(totalsData.map(r => [r.metric, r.value]));
  return { campaigns, totals };
}
