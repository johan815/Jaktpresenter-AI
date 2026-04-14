const BASE = (import.meta.env.VITE_API_URL || '') + '/api';

async function get(path) {
  const res = await fetch(`${BASE}${path}`);
  if (!res.ok) throw new Error(`GET ${path} failed: ${res.status}`);
  return res.json();
}

async function post(path, body) {
  const res = await fetch(`${BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`POST ${path} failed: ${res.status}`);
  return res.json();
}

export const api = {
  health: () => get('/health'),

  goals: {
    list: () => get('/goals'),
    create: (d) => post('/goals', d),
  },

  ideas: {
    list: () => get('/ideas'),
    create: (d) => post('/ideas', d),
    update: (id, d) => {
      return fetch(`${BASE}/ideas/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(d),
      }).then(r => r.json());
    },
  },

  content: { list: () => get('/content') },

  agentLog: { list: () => get('/agent-log') },

  revenue: {
    // daily rows for chart
    list: () => get('/revenue'),
    // aggregated stats (total, orders, aov, trend_pct …)
    stats: (days = 30) => get(`/shopify/revenue?days=${days}`),
    topProducts: () => get('/shopify/top-products'),
  },

  meta: {
    campaigns: () => get('/meta/campaigns'),
    organicPosts: ({ platform, days = 90, limit = 100, post_type } = {}) => {
      const p = new URLSearchParams({ days, limit });
      if (platform) p.set('platform', platform);
      if (post_type) p.set('post_type', post_type);
      return get(`/meta/organic/posts?${p}`);
    },
    syncOrganic: (days = 90) => post('/meta/organic/sync', { days }),
  },

  insights: {
    list: (limit = 3) => get(`/insights?limit=${limit}`),
    run: (days = 30) => post('/insights/run', { days }),
  },
};
