import { supabase } from '../db/client.js';

const GRAPH = 'https://graph.facebook.com/v19.0';

// ---------------------------------------------------------------------------
// Token / account cache
// ---------------------------------------------------------------------------

let _userToken = null;
let _pageToken = null;
let _pageId = null;
let _igId = null;

async function getUserToken() {
  if (_userToken) return _userToken;
  const { data, error } = await supabase
    .from('config').select('value').eq('key', 'meta_access_token').single();
  if (error || !data) throw new Error('Meta access token not found. Run OAuth first: GET /api/meta/auth');
  _userToken = data.value;
  return _userToken;
}

export function clearOrganicCache() {
  _userToken = _pageToken = _pageId = _igId = null;
}

// ---------------------------------------------------------------------------
// Graph API helper
// ---------------------------------------------------------------------------

async function graphGet(path, params = {}, token = null) {
  const t = token ?? await getUserToken();
  const url = new URL(`${GRAPH}${path}`);
  url.searchParams.set('access_token', t);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));

  const res = await fetch(url.toString());
  const json = await res.json();
  if (json.error) {
    if (json.error.code === 190) _userToken = null;
    throw new Error(`Graph ${path}: ${json.error.message} (code ${json.error.code})`);
  }
  return json;
}

async function graphGetAll(path, params = {}, token = null) {
  const results = [];
  let data = await graphGet(path, params, token);
  results.push(...(data.data ?? []));
  while (data.paging?.next) {
    const after = new URL(data.paging.next).searchParams.get('after');
    data = await graphGet(path, { ...params, after }, token);
    results.push(...(data.data ?? []));
  }
  return results;
}

// ---------------------------------------------------------------------------
// Account discovery
// ---------------------------------------------------------------------------

export async function discoverAccounts() {
  if (_pageId && _pageToken) return { pageId: _pageId, igId: _igId, pageToken: _pageToken };

  const { data: configs } = await supabase
    .from('config').select('key,value')
    .in('key', ['meta_page_id', 'meta_ig_id', 'meta_page_token']);
  const saved = Object.fromEntries((configs ?? []).map(c => [c.key, c.value]));

  if (saved.meta_page_id && saved.meta_page_token && saved.meta_ig_id) {
    _pageId = saved.meta_page_id;
    _igId = saved.meta_ig_id;
    _pageToken = saved.meta_page_token;
    return { pageId: _pageId, igId: _igId, pageToken: _pageToken };
  }

  // If we have page creds but no igId, keep them but re-fetch IG from Graph API below
  if (saved.meta_page_id && saved.meta_page_token && !saved.meta_ig_id) {
    const pageId = saved.meta_page_id;
    const pageToken = saved.meta_page_token;
    let igId = null;
    try {
      const r = await graphGet(`/${pageId}`, { fields: 'instagram_business_account' }, pageToken);
      igId = r.instagram_business_account?.id ?? null;
    } catch { /* IG not reachable yet */ }
    if (igId) {
      await supabase.from('config').upsert({ key: 'meta_ig_id', value: igId }, { onConflict: 'key' });
    }
    _pageId = pageId; _igId = igId; _pageToken = pageToken;
    return { pageId, igId, pageToken };
  }

  const pages = await graphGet('/me/accounts', { fields: 'id,name,access_token,instagram_business_account' });
  if (!pages.data?.length) throw new Error('No Facebook Pages found — ensure the account manages a Business Page.');

  // Prefer the Jaktpresenter page by name, then any page with IG, then first
  const page = pages.data.find(p => p.name?.toLowerCase().includes('jaktpresenter'))
    ?? pages.data.find(p => p.instagram_business_account)
    ?? pages.data[0];
  const pageId = page.id;
  const pageToken = page.access_token;

  let igId = page.instagram_business_account?.id ?? null;
  if (!igId) {
    try {
      const r = await graphGet(`/${pageId}`, { fields: 'instagram_business_account' }, pageToken);
      igId = r.instagram_business_account?.id ?? null;
    } catch { /* no IG connected — IG sync will be skipped */ }
  }

  // igId may be null — that's OK, Facebook sync works without it
  const upsertRows = [
    { key: 'meta_page_id', value: pageId },
    { key: 'meta_page_token', value: pageToken },
  ];
  if (igId) upsertRows.push({ key: 'meta_ig_id', value: igId });
  await supabase.from('config').upsert(upsertRows, { onConflict: 'key' });

  _pageId = pageId; _igId = igId; _pageToken = pageToken;
  return { pageId, igId, pageToken };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** First line / sentence of a caption — used as "hook" */
function extractHook(caption) {
  if (!caption) return null;
  const firstLine = caption.split('\n')[0].trim();
  if (firstLine.length <= 120) return firstLine;
  const cut = firstLine.search(/[.!?]/);
  return cut > 0 ? firstLine.slice(0, cut + 1) : firstLine.slice(0, 120);
}

/** Map raw media_type + media_product_type → friendly post_type */
function resolvePostType(mediaType, mediaProductType) {
  if (mediaProductType === 'REELS') return 'reel';
  if (mediaType === 'VIDEO') return 'video';
  if (mediaType === 'CAROUSEL_ALBUM') return 'carousel';
  return 'image';
}

/** Extract numeric value from an IG insight row */
function insightVal(row) {
  return row.values?.[0]?.value ?? row.value ?? 0;
}

// ---------------------------------------------------------------------------
// Instagram — fetch media with per-post insights
// ---------------------------------------------------------------------------

/**
 * Returns metrics per media type.
 * Tries the full set; falls back to minimal if the API rejects a metric.
 */
async function fetchIgMediaInsights(mediaId, postType, token) {
  const base = ['reach', 'impressions', 'saved'];

  const extra = {
    reel:     ['video_views', 'shares', 'ig_reels_avg_watch_time'],
    video:    ['video_views', 'shares'],
    image:    ['shares'],
    carousel: ['shares'],
  };

  const metrics = [...base, ...(extra[postType] ?? [])];

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await graphGet(`/${mediaId}/insights`, { metric: metrics.join(',') }, token);
      return Object.fromEntries((res.data ?? []).map(m => [m.name, insightVal(m)]));
    } catch {
      // On failure, retry without optional metrics
      if (attempt === 0) metrics.splice(0, metrics.length, ...base);
      else return {};
    }
  }
  return {};
}

async function fetchInstagramMedia(limit = 50) {
  const { igId, pageToken } = await discoverAccounts();
  // Use Page-token — works with pages_read_user_content without app review
  const token = pageToken;

  const fields = [
    'id', 'caption', 'media_type', 'media_product_type',
    'timestamp', 'like_count', 'comments_count',
    'permalink', 'thumbnail_url', 'video_duration',
  ].join(',');

  const items = await graphGetAll(`/${igId}/media`, { fields, limit }, token);

  // Enrich each item with per-post insights in parallel (capped concurrency)
  const CHUNK = 5;
  const enriched = [];
  for (let i = 0; i < items.length; i += CHUNK) {
    const chunk = items.slice(i, i + CHUNK);
    const results = await Promise.allSettled(chunk.map(async item => {
      const postType = resolvePostType(item.media_type, item.media_product_type);
      const pi = await fetchIgMediaInsights(item.id, postType, token);
      return { ...item, post_type: postType, post_insights: pi };
    }));
    enriched.push(...results.map(r => (r.status === 'fulfilled' ? r.value : null)).filter(Boolean));
  }

  return enriched;
}

// ---------------------------------------------------------------------------
// Facebook Page — fetch posts with engagement
// ---------------------------------------------------------------------------

async function fetchFacebookPosts(limit = 50) {
  const { pageId, pageToken } = await discoverAccounts();

  const fields = 'id,message,story,created_time,full_picture,attachments{media_type}';
  const items = await graphGetAll(`/${pageId}/posts`, { fields, limit }, pageToken);

  const CHUNK = 5;
  const enriched = [];
  for (let i = 0; i < items.length; i += CHUNK) {
    const chunk = items.slice(i, i + CHUNK);
    const results = await Promise.allSettled(chunk.map(async post => {
      const [likesR, commentsR, sharesR, insightsR] = await Promise.allSettled([
        graphGet(`/${post.id}/likes`, { summary: 'true', limit: 0 }, pageToken),
        graphGet(`/${post.id}/comments`, { summary: 'true', limit: 0 }, pageToken),
        graphGet(`/${post.id}`, { fields: 'shares' }, pageToken),
        graphGet(`/${post.id}/insights`, {
          metric: 'post_impressions,post_impressions_unique,post_engaged_users',
        }, pageToken),
      ]);

      const attType = post.attachments?.data?.[0]?.media_type;
      const postType = attType === 'video' ? 'video' : attType === 'photo' ? 'image' : 'text';

      const insights = {};
      if (insightsR.status === 'fulfilled') {
        for (const m of insightsR.value.data ?? []) insights[m.name] = insightVal(m);
      }

      return {
        ...post,
        post_type: postType,
        likes: likesR.status === 'fulfilled' ? (likesR.value.summary?.total_count ?? 0) : 0,
        comments: commentsR.status === 'fulfilled' ? (commentsR.value.summary?.total_count ?? 0) : 0,
        shares: sharesR.status === 'fulfilled' ? (sharesR.value.shares?.count ?? 0) : 0,
        reach: insights.post_impressions_unique ?? 0,
        impressions: insights.post_impressions ?? 0,
      };
    }));
    enriched.push(...results.map(r => (r.status === 'fulfilled' ? r.value : null)).filter(Boolean));
  }

  return enriched;
}

// ---------------------------------------------------------------------------
// Main sync — saves to organic_posts
// ---------------------------------------------------------------------------

export async function syncMetaOrganic({ days = 90, limit = 50 } = {}) {
  const t0 = Date.now();
  const cutoff = new Date(Date.now() - days * 86400_000);
  const errors = [];
  const summary = { instagram: {}, facebook: {} };

  // ── Instagram ──────────────────────────────────────────────────────────────
  const igResult = await fetchInstagramMedia(limit).catch(err => {
    errors.push(`Instagram: ${err.message}`);
    return [];
  });

  if (igResult.length) {
    // Filter to requested date window
    const posts = igResult.filter(item => new Date(item.timestamp) >= cutoff);
    summary.instagram.fetched = igResult.length;
    summary.instagram.in_window = posts.length;

    let upserted = 0;
    for (const item of posts) {
      const pi = item.post_insights ?? {};
      const avgWatchMs = pi.ig_reels_avg_watch_time ?? 0;
      const avgWatchSec = avgWatchMs / 1000;
      const duration = item.video_duration ?? null;
      const retentionRate = (duration && duration > 0 && avgWatchSec > 0)
        ? Math.round((avgWatchSec / duration) * 1000) / 10   // one decimal
        : null;

      const likes = item.like_count ?? 0;
      const comments = item.comments_count ?? 0;
      const shares = pi.shares ?? 0;
      const saves = pi.saved ?? 0;
      const reach = pi.reach ?? 0;
      const engagementRate = reach > 0
        ? Math.round(((likes + comments + shares + saves) / reach) * 1000) / 10
        : null;

      const row = {
        platform: 'instagram',
        post_id: item.id,
        post_type: item.post_type,
        caption: item.caption ?? null,
        hook: extractHook(item.caption),
        permalink: item.permalink ?? null,
        thumbnail_url: item.thumbnail_url ?? null,
        published_at: item.timestamp,
        reach,
        impressions: pi.impressions ?? 0,
        likes,
        comments,
        shares,
        saves,
        video_views: pi.video_views ?? 0,
        avg_watch_time: avgWatchSec > 0 ? Math.round(avgWatchSec * 10) / 10 : null,
        video_duration: duration,
        retention_rate: retentionRate,
        engagement_rate: engagementRate,
        raw: item,
        synced_at: new Date().toISOString(),
      };

      const { error } = await supabase
        .from('organic_posts')
        .upsert(row, { onConflict: 'platform,post_id' });
      if (error) console.error(`[meta-organic] IG upsert ${item.id}:`, error.message);
      else upserted++;
    }
    summary.instagram.upserted = upserted;
  }

  // ── Facebook ───────────────────────────────────────────────────────────────
  const fbResult = await fetchFacebookPosts(limit).catch(err => {
    errors.push(`Facebook: ${err.message}`);
    return [];
  });

  if (fbResult.length) {
    const posts = fbResult.filter(p => new Date(p.created_time) >= cutoff);
    summary.facebook.fetched = fbResult.length;
    summary.facebook.in_window = posts.length;

    let upserted = 0;
    for (const post of posts) {
      const likes = post.likes ?? 0;
      const comments = post.comments ?? 0;
      const shares = post.shares ?? 0;
      const reach = post.reach ?? 0;
      const engagementRate = reach > 0
        ? Math.round(((likes + comments + shares) / reach) * 1000) / 10
        : null;

      const caption = post.message ?? post.story ?? null;
      const row = {
        platform: 'facebook',
        post_id: post.id,
        post_type: post.post_type,
        caption,
        hook: extractHook(caption),
        published_at: post.created_time,
        reach,
        impressions: post.impressions ?? 0,
        likes,
        comments,
        shares,
        saves: 0,
        engagement_rate: engagementRate,
        raw: post,
        synced_at: new Date().toISOString(),
      };

      const { error } = await supabase
        .from('organic_posts')
        .upsert(row, { onConflict: 'platform,post_id' });
      if (error) console.error(`[meta-organic] FB upsert ${post.id}:`, error.message);
      else upserted++;
    }
    summary.facebook.upserted = upserted;
  }

  const durationMs = Date.now() - t0;
  await supabase.from('agent_log').insert({
    agent: 'meta-organic-sync',
    action: `sync:${days}d`,
    input: JSON.stringify({ days, limit }),
    output: JSON.stringify({ summary, errors }),
    status: errors.length === 0 ? 'ok' : 'partial',
    duration_ms: durationMs,
  });

  console.log('[meta-organic] Sync complete:', JSON.stringify(summary));
  if (errors.length) console.warn('[meta-organic] Errors:', errors);
  return { summary, errors };
}

// ---------------------------------------------------------------------------
// Getter — read from organic_posts table
// ---------------------------------------------------------------------------

export async function getOrganicPosts({ platform, days = 90, limit = 100, post_type } = {}) {
  const since = new Date(Date.now() - days * 86400_000).toISOString();

  let query = supabase
    .from('organic_posts')
    .select('*')
    .gte('published_at', since)
    .order('published_at', { ascending: false })
    .limit(limit);

  if (platform) query = query.eq('platform', platform);
  if (post_type) query = query.eq('post_type', post_type);

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data ?? [];
}
