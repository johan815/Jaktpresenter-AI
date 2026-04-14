import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import cron from 'node-cron';
import { supabase } from './db/client.js';
import { syncShopify, getRevenueStats, getTopProducts, clearTokenCache } from './integrations/shopify.js';
import { handleAuthStart, handleAuthCallback } from './routes/shopifyAuth.js';
import { syncMeta, getCampaignStats } from './integrations/meta-ads.js';
import { handleAuthStart as metaAuthStart, handleAuthCallback as metaAuthCallback, } from './routes/metaAuth.js';
import { clearMetaTokenCache } from './integrations/meta-ads.js';
import {
  syncMetaOrganic,
  getOrganicPosts,
  clearOrganicCache,
} from './integrations/meta-organic.js';
import { runAnalyst, getLatestInsights } from './agents/analyst.js';

const app = express();
app.use(cors());
app.use(express.json());

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', ts: new Date().toISOString() });
});

// Goals
app.get('/api/goals', async (_req, res) => {
  const { data, error } = await supabase
    .from('goals')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

app.post('/api/goals', async (req, res) => {
  const { title, description, metric, target_value, deadline } = req.body;
  const { data, error } = await supabase
    .from('goals')
    .insert({ title, description, metric, target_value, deadline })
    .select('id')
    .single();
  if (error) return res.status(500).json({ error: error.message });
  res.json({ id: data.id });
});

// Ideas
app.get('/api/ideas', async (_req, res) => {
  const { data, error } = await supabase
    .from('ideas')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

app.post('/api/ideas', async (req, res) => {
  const { title, description, source, platform, goal_id } = req.body;
  const { data, error } = await supabase
    .from('ideas')
    .insert({ title, description, source, platform, goal_id })
    .select('id')
    .single();
  if (error) return res.status(500).json({ error: error.message });
  res.json({ id: data.id });
});

app.patch('/api/ideas/:id', async (req, res) => {
  const { id } = req.params;
  const updates = req.body;
  const { data, error } = await supabase
    .from('ideas')
    .update(updates)
    .eq('id', id)
    .select()
    .single();
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

// Content items
app.get('/api/content', async (_req, res) => {
  const { data, error } = await supabase
    .from('content_items')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

// Agent log
app.get('/api/agent-log', async (_req, res) => {
  const { data, error } = await supabase
    .from('agent_log')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

// Daily revenue
app.get('/api/revenue', async (_req, res) => {
  const { data, error } = await supabase
    .from('daily_revenue')
    .select('*')
    .order('date', { ascending: false })
    .limit(30);
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

// Channel data
app.get('/api/channel-data', async (req, res) => {
  const { platform } = req.query;
  let query = supabase
    .from('channel_data')
    .select('*')
    .order('date', { ascending: false })
    .limit(platform ? 30 : 100);
  if (platform) query = query.eq('platform', platform);
  const { data, error } = await query;
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

// Shopify OAuth
app.get('/api/shopify/auth', handleAuthStart);
app.get('/api/shopify/auth/callback', async (req, res) => {
  await handleAuthCallback(req, res);
  clearTokenCache(); // bust in-memory cache so next sync uses new token
});

// Shopify data
app.post('/api/shopify/sync', async (req, res) => {
  const { days = 90 } = req.body;
  try {
    const summary = await syncShopify({ days });
    res.json({ ok: true, summary });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.get('/api/shopify/revenue', async (req, res) => {
  const days = parseInt(req.query.days) || 30;
  try {
    res.json(await getRevenueStats({ days }));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/shopify/top-products', async (req, res) => {
  try {
    res.json(await getTopProducts({ date: req.query.date }));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Meta OAuth
app.get('/api/meta/auth', metaAuthStart);
app.get('/api/meta/auth/callback', async (req, res) => {
  await metaAuthCallback(req, res);
  clearMetaTokenCache();
  clearOrganicCache();
});

// Meta data
app.post('/api/meta/sync', async (req, res) => {
  const { datePreset = 'last_30d', since, until } = req.body;
  try {
    const result = await syncMeta({ datePreset, since, until });
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.get('/api/meta/campaigns', async (req, res) => {
  try {
    res.json(await getCampaignStats({ date: req.query.date }));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Meta organic
app.post('/api/meta/organic/sync', async (req, res) => {
  const { days = 30 } = req.body;
  try {
    const result = await syncMetaOrganic({ days });
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.get('/api/meta/organic/posts', async (req, res) => {
  const days = parseInt(req.query.days) || 90;
  const limit = parseInt(req.query.limit) || 100;
  const { platform, post_type } = req.query;
  try {
    res.json(await getOrganicPosts({ platform, days, limit, post_type }));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Analyst agent
app.post('/api/insights/run', async (req, res) => {
  const { days = 30 } = req.body;
  try {
    const result = await runAnalyst({ days });
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.get('/api/insights', async (req, res) => {
  const limit = parseInt(req.query.limit) || 5;
  try {
    res.json(await getLatestInsights({ limit }));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`Backend running on http://localhost:${PORT}`));

// ---------------------------------------------------------------------------
// Scheduled jobs
// ---------------------------------------------------------------------------

async function logCron(job, status, output, durationMs) {
  await supabase.from('agent_log').insert({
    agent: 'cron',
    action: job,
    input: null,
    output: typeof output === 'string' ? output : JSON.stringify(output),
    status,
    duration_ms: durationMs,
  });
}

// 23:59 every night — sync all data sources
cron.schedule('59 23 * * *', async () => {
  console.log('[cron] 23:59 nightly sync starting...');
  const t0 = Date.now();

  const results = {};
  const errors = [];

  try {
    results.shopify = await syncShopify({ days: 90 });
  } catch (err) {
    errors.push(`shopify: ${err.message}`);
    console.error('[cron] Shopify sync failed:', err.message);
  }

  try {
    results.meta_ads = await syncMeta({ datePreset: 'last_90d' });
  } catch (err) {
    errors.push(`meta_ads: ${err.message}`);
    console.error('[cron] Meta Ads sync failed:', err.message);
  }

  try {
    results.meta_organic = await syncMetaOrganic({ days: 90 });
  } catch (err) {
    errors.push(`meta_organic: ${err.message}`);
    console.error('[cron] Meta Organic sync failed:', err.message);
  }

  const status = errors.length === 0 ? 'ok' : errors.length < 3 ? 'partial' : 'error';
  await logCron('nightly-sync', status, { results: Object.keys(results), errors }, Date.now() - t0);
  console.log(`[cron] Nightly sync done in ${Date.now() - t0}ms — status: ${status}`);
}, { timezone: 'Europe/Stockholm' });

// 06:00 every morning — run analyst
cron.schedule('0 6 * * *', async () => {
  console.log('[cron] 06:00 analyst run starting...');
  const t0 = Date.now();
  try {
    const { insights } = await runAnalyst({ days: 30 });
    await logCron('morning-analyst', 'ok', { summary: insights.summary }, Date.now() - t0);
    console.log('[cron] Morning analyst done in', Date.now() - t0, 'ms');
  } catch (err) {
    await logCron('morning-analyst', 'error', err.message, Date.now() - t0);
    console.error('[cron] Morning analyst failed:', err.message);
  }
}, { timezone: 'Europe/Stockholm' });
