import Anthropic from '@anthropic-ai/sdk';
import { supabase } from '../db/client.js';
import { BRAND_DNA } from './brandDna.js';

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const SYSTEM_PROMPT = `Du är en senior e-handelsstrateg och dataanalytiker för jaktpresenter.se.
Du analyserar försäljningsdata, annonsdata, organisk social media och KPI:er och ger konkreta, handlingsbara insikter.

${BRAND_DNA}

## Ditt analysformat
Svara ALLTID med giltig JSON i exakt detta format:
{
  "summary": "En mening som sammanfattar läget just nu",
  "period": "vilken period analysen gäller",
  "insights": [
    {
      "topic": "Kategori (t.ex. Försäljning, Meta Ads, Instagram Organisk, Facebook Organisk, Produkter, Återköp)",
      "what": "Vad händer — konkret, med siffror",
      "why": "Varför det spelar roll för verksamheten",
      "action": "Exakt vad vi gör åt det — specifikt och genomförbart"
    }
  ],
  "alerts": [
    "Kritiska varningar som kräver omedelbar uppmärksamhet"
  ],
  "opportunities": [
    "Identifierade möjligheter att agera på inom 7 dagar"
  ],
  "score": {
    "overall": 1-10,
    "revenue_trend": "up|down|stable",
    "ads_efficiency": "good|ok|poor",
    "retention": "good|ok|poor",
    "organic_reach": "growing|stable|declining"
  }
}

## Om organisk social media — analysregler
När organic_posts-data finns, MÅSTE du:

1. **Hook-analys**: Jämför engagement_rate per hook. Identifiera mönster — frågor vs påståenden vs siffror.
   Exempel på insikt: 'Reels med frågehook ("Vet du vad...?") har i snitt 3.8% ER vs 1.2% för produkthooks.'

2. **Retention-analys för reels**: Gruppera reels i <15s / 15–30s / 30–60s / 60s+.
   Retention_rate = avg_watch_time / video_duration × 100. Mål: >40% = bra, <25% = för långt.
   Lyft den reel som har bäst retention och förklara varför hooken troligen höll tittarna kvar.

3. **Boost-kandidater**: Inlägg med engagement_rate > 3% OCH (om reel) retention > 35% är värda betald räckvidd.
   Ge alltid ett konkret budgetförslag: 'Boost reel [hook] med 150–200 kr/dag i 5 dagar → förväntad räckvidd X.'

4. **Format-ranking**: Vilken format (reel/image/carousel) presterar bäst i genomsnitt? Ge siffror.

5. **Synergi betalt/organiskt**: Identifiera om de bäst organiskt presterande produkterna (Första Såten, Slaktsupen etc.)
   är samma som vi kör betalt på — om inte, rekommendera att testa dem som betalda annonser.

Var specifik med siffror. Referera till faktiska kampanjnamn, produktnamn och inläggshooks.
Skriv på svenska. Undvik fluff — varje mening ska ha substans.`;

// ---------------------------------------------------------------------------
// Data fetchers
// ---------------------------------------------------------------------------

async function fetchRevenueData(days = 30) {
  const since = new Date(Date.now() - days * 86400_000).toISOString().slice(0, 10);
  const { data, error } = await supabase
    .from('daily_revenue')
    .select('*')
    .gte('date', since)
    .order('date', { ascending: false });
  if (error) throw new Error(`Revenue fetch: ${error.message}`);
  return data ?? [];
}

async function fetchMetaData(days = 30) {
  const since = new Date(Date.now() - days * 86400_000).toISOString().slice(0, 10);
  const { data, error } = await supabase
    .from('channel_data')
    .select('*')
    .eq('platform', 'meta')
    .gte('date', since)
    .order('date', { ascending: false });
  if (error) throw new Error(`Meta fetch: ${error.message}`);
  return data ?? [];
}

async function fetchTopProducts(days = 30) {
  const since = new Date(Date.now() - days * 86400_000).toISOString().slice(0, 10);
  const { data, error } = await supabase
    .from('channel_data')
    .select('*')
    .eq('platform', 'shopify')
    .like('metric', 'top_product_rank_%')
    .gte('date', since)
    .order('date', { ascending: false });
  if (error) throw new Error(`Products fetch: ${error.message}`);
  // Deduplicate by rank, take latest
  const seen = new Set();
  return (data ?? []).filter(r => {
    if (seen.has(r.metric)) return false;
    seen.add(r.metric);
    return true;
  }).map(r => r.raw);
}

async function fetchRepeatRate(days = 30) {
  const since = new Date(Date.now() - days * 86400_000).toISOString().slice(0, 10);
  const { data } = await supabase
    .from('channel_data')
    .select('value,date')
    .eq('platform', 'shopify')
    .eq('metric', 'repeat_purchase_rate')
    .gte('date', since)
    .order('date', { ascending: false })
    .limit(1)
    .single();
  return data?.value ?? null;
}

async function fetchGoals() {
  const { data } = await supabase
    .from('goals')
    .select('*')
    .eq('status', 'active');
  return data ?? [];
}

async function fetchOrganicData(days = 90) {
  const since = new Date(Date.now() - days * 86400_000).toISOString();

  const { data, error } = await supabase
    .from('organic_posts')
    .select('platform,post_type,hook,caption,published_at,reach,impressions,likes,comments,shares,saves,video_views,avg_watch_time,video_duration,retention_rate,engagement_rate,permalink')
    .gte('published_at', since)
    .order('published_at', { ascending: false })
    .limit(100);

  if (error) throw new Error(`Organic fetch: ${error.message}`);
  if (!data?.length) return null;

  const posts = data;

  // ── Format breakdown ──────────────────────────────────────────────────────
  const byFormat = {};
  for (const p of posts) {
    const fmt = p.post_type ?? 'unknown';
    if (!byFormat[fmt]) byFormat[fmt] = { count: 0, total_er: 0, er_count: 0, total_likes: 0, total_comments: 0, total_retention: 0, retention_count: 0 };
    byFormat[fmt].count++;
    byFormat[fmt].total_likes += p.likes ?? 0;
    byFormat[fmt].total_comments += p.comments ?? 0;
    if (p.engagement_rate != null) { byFormat[fmt].total_er += p.engagement_rate; byFormat[fmt].er_count++; }
    if (p.retention_rate != null) { byFormat[fmt].total_retention += p.retention_rate; byFormat[fmt].retention_count++; }
  }
  const formatSummary = Object.fromEntries(
    Object.entries(byFormat).map(([fmt, s]) => [fmt, {
      count: s.count,
      avg_likes: s.count > 0 ? Math.round(s.total_likes / s.count * 10) / 10 : 0,
      avg_comments: s.count > 0 ? Math.round(s.total_comments / s.count * 10) / 10 : 0,
      avg_engagement_rate: s.er_count > 0 ? Math.round(s.total_er / s.er_count * 10) / 10 : null,
      avg_retention_rate: s.retention_count > 0 ? Math.round(s.total_retention / s.retention_count * 10) / 10 : null,
    }])
  );

  // ── Top performers ────────────────────────────────────────────────────────
  const postSummary = p => ({
    post_type: p.post_type,
    hook: p.hook,
    published_at: p.published_at?.slice(0, 10),
    reach: p.reach,
    engagement_rate: p.engagement_rate,
    retention_rate: p.retention_rate,
    likes: p.likes,
    comments: p.comments,
    shares: p.shares,
    saves: p.saves,
    video_duration: p.video_duration,
    avg_watch_time: p.avg_watch_time,
    permalink: p.permalink,
  });

  // When reach is unavailable (no insights permission), fall back to raw engagement sum
  const engagementScore = p => p.engagement_rate != null
    ? p.engagement_rate
    : (p.likes ?? 0) + (p.comments ?? 0) + (p.shares ?? 0) + (p.saves ?? 0);

  const hasReach = posts.some(p => (p.reach ?? 0) > 0);

  const topByEngagement = [...posts]
    .sort((a, b) => engagementScore(b) - engagementScore(a))
    .slice(0, 5)
    .map(postSummary);

  const topReelsByRetention = [...posts]
    .filter(p => p.post_type === 'reel' && p.retention_rate != null)
    .sort((a, b) => b.retention_rate - a.retention_rate)
    .slice(0, 5)
    .map(postSummary);

  // ── Boost candidates ──────────────────────────────────────────────────────
  const boostCandidates = posts
    .sort((a, b) => engagementScore(b) - engagementScore(a))
    .slice(0, 3)
    .map(postSummary);

  // ── Duration buckets (reels only) ─────────────────────────────────────────
  const reels = posts.filter(p => p.post_type === 'reel' && p.video_duration);
  const durationBuckets = { '<15s': [], '15-30s': [], '30-60s': [], '60s+': [] };
  for (const r of reels) {
    const d = r.video_duration;
    const bucket = d < 15 ? '<15s' : d < 30 ? '15-30s' : d < 60 ? '30-60s' : '60s+';
    durationBuckets[bucket].push(r);
  }
  const durationAnalysis = Object.fromEntries(
    Object.entries(durationBuckets)
      .filter(([, v]) => v.length > 0)
      .map(([bucket, items]) => {
        const avgEr = items.reduce((s, i) => s + (i.engagement_rate ?? 0), 0) / items.length;
        const avgRet = items.filter(i => i.retention_rate != null).reduce((s, i) => s + i.retention_rate, 0) / (items.filter(i => i.retention_rate != null).length || 1);
        return [bucket, { count: items.length, avg_engagement_rate: Math.round(avgEr * 10) / 10, avg_retention_rate: Math.round(avgRet * 10) / 10 }];
      })
  );

  return {
    total_posts: posts.length,
    reach_data_available: hasReach,
    note: hasReach ? null : 'reach/impressions saknas (kräver App Review) — engagement rankat på likes+kommentarer',
    by_platform: {
      instagram: posts.filter(p => p.platform === 'instagram').length,
      facebook: posts.filter(p => p.platform === 'facebook').length,
    },
    by_format: formatSummary,
    reels_by_duration: durationAnalysis,
    top_by_engagement: topByEngagement,
    top_reels_by_retention: topReelsByRetention,
    boost_candidates: boostCandidates,
  };
}

// ---------------------------------------------------------------------------
// Build analytics context
// ---------------------------------------------------------------------------

function buildContext(revenue, metaData, topProducts, repeatRate, goals, days, organic = null) {
  // Revenue stats
  const totalRevenue = revenue.reduce((s, r) => s + parseFloat(r.revenue), 0);
  const totalOrders = revenue.reduce((s, r) => s + r.orders, 0);
  const aov = totalOrders > 0 ? totalRevenue / totalOrders : 0;

  // Revenue trend: compare first half vs second half of period
  const mid = Math.floor(revenue.length / 2);
  const recentHalf = revenue.slice(0, mid);
  const olderHalf = revenue.slice(mid);
  const recentRevenue = recentHalf.reduce((s, r) => s + parseFloat(r.revenue), 0);
  const olderRevenue = olderHalf.reduce((s, r) => s + parseFloat(r.revenue), 0);
  const trendPct = olderRevenue > 0
    ? Math.round(((recentRevenue - olderRevenue) / olderRevenue) * 100)
    : 0;

  // Daily average
  const dailyAvg = revenue.length > 0 ? totalRevenue / revenue.length : 0;

  // Best and worst days
  const sorted = [...revenue].sort((a, b) => parseFloat(b.revenue) - parseFloat(a.revenue));
  const bestDay = sorted[0] ?? null;
  const worstDay = sorted[sorted.length - 1] ?? null;

  // Meta totals (from channel_data total_ metrics, latest date)
  const latestDate = metaData[0]?.date;
  const metaTotals = {};
  metaData.filter(r => r.date === latestDate && r.metric.startsWith('total_')).forEach(r => {
    metaTotals[r.metric] = r.value;
  });

  // Meta campaigns (from raw field, deduplicate by campaign_id)
  const campaigns = new Map();
  metaData
    .filter(r => r.raw?.campaign_id && !r.metric.startsWith('total_'))
    .forEach(r => {
      if (!campaigns.has(r.raw.campaign_id)) campaigns.set(r.raw.campaign_id, r.raw);
    });
  const campaignList = [...campaigns.values()].sort((a, b) => b.roas - a.roas);

  return {
    period_days: days,
    generated_at: new Date().toISOString(),
    revenue: {
      total: Math.round(totalRevenue),
      orders: totalOrders,
      aov: Math.round(aov),
      daily_avg: Math.round(dailyAvg),
      trend_pct: trendPct,
      best_day: bestDay ? { date: bestDay.date, revenue: parseFloat(bestDay.revenue), orders: bestDay.orders } : null,
      worst_day: worstDay ? { date: worstDay.date, revenue: parseFloat(worstDay.revenue), orders: worstDay.orders } : null,
    },
    repeat_purchase_rate_pct: repeatRate,
    meta_ads: {
      totals: metaTotals,
      campaigns: campaignList,
    },
    top_products: topProducts,
    goals: goals.map(g => ({
      title: g.title,
      metric: g.metric,
      target: g.target_value,
      current: g.current_value,
      progress_pct: g.target_value > 0 ? Math.round((g.current_value / g.target_value) * 100) : 0,
    })),
    organic: organic ?? null,
  };
}

// ---------------------------------------------------------------------------
// Run analysis
// ---------------------------------------------------------------------------

export async function runAnalyst({ days = 30 } = {}) {
  const t0 = Date.now();

  if (!process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_API_KEY === 'your_anthropic_api_key') {
    throw new Error('ANTHROPIC_API_KEY must be set in .env');
  }

  // 1. Fetch all data in parallel (organic is best-effort — won't fail the analysis)
  const [revenue, metaData, topProducts, repeatRate, goals, organic] = await Promise.all([
    fetchRevenueData(days),
    fetchMetaData(days),
    fetchTopProducts(days),
    fetchRepeatRate(days),
    fetchGoals(),
    fetchOrganicData(days).catch(() => null),
  ]);

  // 2. Build context
  const context = buildContext(revenue, metaData, topProducts, repeatRate, goals, days, organic);

  // 3. Call Claude
  const userMessage = `Analysera följande data för jaktpresenter.se och ge insikter:

\`\`\`json
${JSON.stringify(context, null, 2)}
\`\`\`

Ge mig en komplett analys med konkreta åtgärder baserade på denna data.`;

  const message = await anthropic.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 6000,
    system: SYSTEM_PROMPT,
    messages: [{ role: 'user', content: userMessage }],
  });

  // 4. Parse JSON response
  const rawText = message.content[0].text;
  let insights;
  try {
    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    insights = JSON.parse(jsonMatch ? jsonMatch[0] : rawText);
  } catch {
    insights = { summary: rawText, raw: true };
  }

  // 5. Save to agent_log
  const durationMs = Date.now() - t0;
  await supabase.from('agent_log').insert({
    agent: 'analyst',
    action: `analyze:${days}d`,
    input: JSON.stringify({ days, context_snapshot: { revenue: context.revenue, meta_totals: context.meta_ads.totals, has_organic: !!organic } }),
    output: JSON.stringify(insights),
    status: 'ok',
    duration_ms: durationMs,
  });

  return { insights, context };
}

// ---------------------------------------------------------------------------
// Get latest saved insights from agent_log
// ---------------------------------------------------------------------------

export async function getLatestInsights({ limit = 5 } = {}) {
  const { data, error } = await supabase
    .from('agent_log')
    .select('*')
    .eq('agent', 'analyst')
    .eq('status', 'ok')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);

  return data.map(row => ({
    id: row.id,
    created_at: row.created_at,
    duration_ms: row.duration_ms,
    insights: (() => { try { return JSON.parse(row.output); } catch { return row.output; } })(),
  }));
}
