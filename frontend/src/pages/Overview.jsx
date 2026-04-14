import React, { useEffect, useState } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, ReferenceLine,
} from 'recharts';
import { api } from '../lib/api.js';

const OLIVE = '#4A521F';
const GOLD  = '#B8860B';

function fmt(n) {
  if (n == null) return '—';
  return new Intl.NumberFormat('sv-SE', { style: 'currency', currency: 'SEK', maximumFractionDigits: 0 }).format(n);
}

function KpiCard({ label, value, sub, color, icon }) {
  return (
    <div style={{
      background: '#fff', border: '1px solid var(--border)',
      borderRadius: 12, padding: '1.1rem 1.4rem',
      flex: 1, minWidth: 140,
    }}>
      <div style={{ fontSize: '0.75rem', color: 'var(--muted)', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 5 }}>
        {icon && <span>{icon}</span>}{label}
      </div>
      <div style={{ fontSize: '1.7rem', fontWeight: 800, color: color || 'var(--text)', lineHeight: 1.1 }}>{value}</div>
      {sub && <div style={{ fontSize: '0.75rem', color: 'var(--muted)', marginTop: 5 }}>{sub}</div>}
    </div>
  );
}

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div style={{
      background: '#fff', border: '1px solid var(--border)',
      borderRadius: 8, padding: '0.6rem 1rem', fontSize: '0.85rem', boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
    }}>
      <div style={{ color: 'var(--muted)', marginBottom: 3 }}>{label}</div>
      <div style={{ fontWeight: 700 }}>{fmt(payload[0]?.value)}</div>
      {payload[1] && <div style={{ color: 'var(--muted)' }}>{payload[1].value} ordrar</div>}
    </div>
  );
};

const STATUS_DOT = { ok: '#2E7D32', error: '#C62828', partial: '#B8860B' };

export default function Overview() {
  const [stats, setStats] = useState(null);
  const [dailyRows, setDailyRows] = useState([]);
  const [products, setProducts] = useState([]);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      api.revenue.stats(30).catch(() => null),
      api.revenue.list().catch(() => []),
      api.revenue.topProducts().catch(() => []),
      api.agentLog.list().catch(() => []),
    ]).then(([s, rows, prods, agentLogs]) => {
      setStats(s);
      setDailyRows([...(rows || [])].sort((a, b) => a.date.localeCompare(b.date)).slice(-30));
      setProducts(prods || []);
      setLogs((agentLogs || []).slice(0, 4));
      setLoading(false);
    });
  }, []);

  const trendPct = stats?.trend_pct ?? 0;
  const trendColor = trendPct >= 0 ? 'var(--green)' : 'var(--red)';
  const trendLabel = stats?.trend_pct != null ? `${trendPct > 0 ? '+' : ''}${trendPct}% vs förra perioden` : null;

  // Weekly + daily estimate from last 30 days total
  const weekEst = stats?.daily_avg != null ? stats.daily_avg * 7 : null;
  const todayEst = stats?.daily_avg ?? null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <h1 style={{ fontSize: '1.3rem', fontWeight: 800, color: 'var(--text)', margin: 0 }}>
        Översikt — senaste 30 dagarna
      </h1>

      {/* KPI row */}
      <div style={{ display: 'flex', gap: '0.85rem', flexWrap: 'wrap' }}>
        <KpiCard
          label="Omsättning 30 dagar"
          icon="💰"
          value={loading ? '…' : fmt(stats?.total)}
          sub={trendLabel}
          color={stats ? trendColor : undefined}
        />
        <KpiCard
          label="Veckosn. (est.)"
          icon="📅"
          value={loading ? '…' : fmt(weekEst)}
          sub="Baserat på dagssnitt"
        />
        <KpiCard
          label="Idag (est.)"
          icon="📈"
          value={loading ? '…' : fmt(todayEst)}
          sub={stats?.orders != null ? `${stats.orders} ordrar totalt` : null}
        />
        <KpiCard
          label="AOV"
          icon="🛒"
          value={loading ? '…' : fmt(stats?.aov)}
          sub="Mål: 600 kr"
          color={stats?.aov >= 600 ? 'var(--green)' : stats?.aov ? GOLD : undefined}
        />
      </div>

      {/* Chart */}
      <div style={{
        background: '#fff', border: '1px solid var(--border)',
        borderRadius: 12, padding: '1.25rem 1.5rem',
      }}>
        <div style={{ fontWeight: 700, marginBottom: '1rem', fontSize: '0.95rem' }}>Intäkt per dag</div>
        {dailyRows.length === 0 ? (
          <div style={{ color: 'var(--muted)', padding: '2rem 0', textAlign: 'center' }}>Ingen data</div>
        ) : (
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={dailyRows} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#F0EFE8" vertical={false} />
              <XAxis
                dataKey="date"
                tick={{ fontSize: 10, fill: '#9CA3AF' }}
                tickFormatter={d => d.slice(5)}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 10, fill: '#9CA3AF' }}
                tickFormatter={v => `${Math.round(v / 1000)}k`}
                width={32}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip content={<CustomTooltip />} cursor={{ fill: '#F5F5EE' }} />
              <Bar dataKey="revenue" fill={OLIVE} radius={[3, 3, 0, 0]} maxBarSize={28} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* Bottom row: Top products + Agent log */}
      <div style={{ display: 'flex', gap: '1.25rem', flexWrap: 'wrap' }}>
        {/* Top products */}
        <div style={{
          background: '#fff', border: '1px solid var(--border)',
          borderRadius: 12, padding: '1.25rem 1.5rem', flex: '1 1 300px',
        }}>
          <div style={{ fontWeight: 700, marginBottom: '1rem', fontSize: '0.95rem' }}>Toppprodukter</div>
          {products.length === 0 ? (
            <div style={{ color: 'var(--muted)' }}>Ingen produktdata</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              {products.slice(0, 5).map((p, i) => {
                const maxRev = products[0]?.revenue || 1;
                const pct = Math.round((p.revenue / maxRev) * 100);
                return (
                  <div key={p.product_id || i}>
                    <div style={{
                      display: 'flex', justifyContent: 'space-between',
                      fontSize: '0.85rem', marginBottom: 5,
                    }}>
                      <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        <span style={{
                          width: 20, height: 20, borderRadius: '50%',
                          background: i === 0 ? GOLD : 'var(--border)',
                          color: i === 0 ? '#fff' : 'var(--muted)',
                          fontSize: '0.7rem', fontWeight: 700,
                          display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                        }}>{i + 1}</span>
                        <span style={{ fontWeight: i === 0 ? 600 : 400 }}>{p.title}</span>
                      </span>
                      <span style={{ fontWeight: 600, whiteSpace: 'nowrap', marginLeft: 8 }}>
                        {fmt(p.revenue)}
                        <span style={{ color: 'var(--muted)', fontWeight: 400, marginLeft: 5, fontSize: '0.75rem' }}>{p.quantity} st</span>
                      </span>
                    </div>
                    <div style={{ height: 4, background: '#F0EFE8', borderRadius: 2 }}>
                      <div style={{
                        width: `${pct}%`, height: '100%',
                        background: i === 0 ? GOLD : OLIVE,
                        borderRadius: 2, opacity: 0.75 + i * 0.05,
                      }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Recent agent log */}
        <div style={{
          background: '#fff', border: '1px solid var(--border)',
          borderRadius: 12, padding: '1.25rem 1.5rem', flex: '1 1 260px',
        }}>
          <div style={{ fontWeight: 700, marginBottom: '1rem', fontSize: '0.95rem' }}>Senaste agentaktivitet</div>
          {logs.length === 0 ? (
            <div style={{ color: 'var(--muted)', fontSize: '0.85rem' }}>Ingen logg ännu.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              {logs.map(log => (
                <div key={log.id} style={{
                  display: 'flex', alignItems: 'flex-start', gap: '0.6rem',
                  paddingBottom: '0.65rem', borderBottom: '1px solid var(--border)',
                }}>
                  <span style={{
                    width: 8, height: 8, borderRadius: '50%', flexShrink: 0, marginTop: 5,
                    background: STATUS_DOT[log.status] || '#9CA3AF',
                  }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: '0.8rem', fontWeight: 600 }}>{log.agent}</div>
                    <div style={{
                      fontSize: '0.75rem', color: 'var(--muted)',
                      whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                    }}>{log.action}</div>
                  </div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--muted)', whiteSpace: 'nowrap', flexShrink: 0 }}>
                    {log.created_at ? new Date(log.created_at).toLocaleString('sv-SE', { dateStyle: 'short', timeStyle: 'short' }) : ''}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
