import React, { useEffect, useState } from 'react';
import { api } from '../lib/api.js';

const OLIVE = '#4A521F';
const GOLD  = '#B8860B';

function fmt(n) {
  if (n == null) return '—';
  return new Intl.NumberFormat('sv-SE', { style: 'currency', currency: 'SEK', maximumFractionDigits: 0 }).format(n);
}

function ProgressBar({ pct, color }) {
  const w = Math.min(pct, 100);
  return (
    <div style={{ height: 7, background: '#F0EFE8', borderRadius: 4, overflow: 'hidden', marginTop: 6 }}>
      <div style={{
        width: `${w}%`, height: '100%',
        background: color || OLIVE,
        borderRadius: 4, transition: 'width 0.4s',
      }} />
    </div>
  );
}

function KpiChip({ label, value, color }) {
  return (
    <div style={{
      background: '#fff', border: '1px solid var(--border)',
      borderRadius: 10, padding: '0.75rem 1.1rem', flex: 1, minWidth: 130,
    }}>
      <div style={{ fontSize: '0.72rem', color: 'var(--muted)', marginBottom: 4 }}>{label}</div>
      <div style={{ fontSize: '1.35rem', fontWeight: 800, color: color || 'var(--text)' }}>{value}</div>
    </div>
  );
}

const CHANNEL_META = {
  meta: { label: 'Meta Ads', icon: '📘', color: '#1877F2' },
  google: { label: 'Google Ads', icon: '🔍', color: '#4285F4' },
  tiktok: { label: 'TikTok Ads', icon: '🎵', color: '#010101' },
};

export default function GoalsBudget() {
  const [goals, setGoals] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [totals, setTotals] = useState({});
  const [insight, setInsight] = useState(null);
  const [loading, setLoading] = useState(true);
  const [monthlyGoal, setMonthlyGoal] = useState('');

  useEffect(() => {
    Promise.all([
      api.goals.list().catch(() => []),
      api.meta.campaigns().catch(() => ({})),
      api.insights.list(1).catch(() => []),
    ]).then(([g, c, ins]) => {
      setGoals(Array.isArray(g) ? g : []);
      const list = Array.isArray(c) ? c : (Array.isArray(c?.campaigns) ? c.campaigns : []);
      setCampaigns(list);
      setTotals(c?.totals || {});
      setInsight(ins?.[0] || null);
      setLoading(false);
    });
  }, []);

  const goalNum = parseFloat(monthlyGoal.replace(/\s/g, '').replace(',', '.')) || 0;
  const weekGoal = goalNum > 0 ? goalNum / 4.33 : null;
  const dayGoal  = goalNum > 0 ? goalNum / 30 : null;

  const totalSpend   = campaigns.reduce((s, c) => s + (c.spend || 0), 0);
  const totalRevenue = campaigns.reduce((s, c) => s + (c.purchase_value || 0), 0);
  const blendedRoas  = totalSpend > 0 ? totalRevenue / totalSpend : null;
  const totalConversions = campaigns.reduce((s, c) => s + (c.conversions || 0), 0);

  const roasColor = (r) => r == null ? 'var(--text)' : r >= 2 ? 'var(--green)' : r >= 1.4 ? GOLD : 'var(--red)';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <h1 style={{ fontSize: '1.3rem', fontWeight: 800, margin: 0 }}>Mål & Budget</h1>

      {/* Monthly goal input */}
      <div style={{
        background: '#fff', border: '1px solid var(--border)',
        borderRadius: 12, padding: '1.25rem 1.5rem',
      }}>
        <div style={{ fontWeight: 700, fontSize: '0.95rem', marginBottom: '1rem' }}>Månadsmål</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <div style={{ position: 'relative' }}>
            <input
              type="text"
              value={monthlyGoal}
              onChange={e => setMonthlyGoal(e.target.value)}
              placeholder="t.ex. 200 000"
              style={{
                border: '1px solid var(--border)', borderRadius: 8,
                padding: '0.55rem 2.5rem 0.55rem 0.85rem',
                fontSize: '1.1rem', fontWeight: 700, width: 160,
                color: 'var(--text)', background: 'var(--bg)',
                outline: 'none',
              }}
            />
            <span style={{
              position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)',
              fontSize: '0.8rem', color: 'var(--muted)', fontWeight: 400,
            }}>kr</span>
          </div>
          {goalNum > 0 && (
            <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
              <div style={{
                background: 'rgba(74,82,31,0.08)', borderRadius: 8,
                padding: '0.5rem 1rem', fontSize: '0.85rem',
              }}>
                <span style={{ color: 'var(--muted)' }}>Vecka: </span>
                <span style={{ fontWeight: 700 }}>{fmt(weekGoal)}</span>
              </div>
              <div style={{
                background: 'rgba(74,82,31,0.08)', borderRadius: 8,
                padding: '0.5rem 1rem', fontSize: '0.85rem',
              }}>
                <span style={{ color: 'var(--muted)' }}>Dag: </span>
                <span style={{ fontWeight: 700 }}>{fmt(dayGoal)}</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Intäktsmål från databasen */}
      {!loading && goals.length > 0 && (
        <section>
          <h2 style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--muted)', marginBottom: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
            Intäktsmål
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {goals.map(g => {
              const pct = g.target_value > 0 ? Math.min(Math.round((g.current_value / g.target_value) * 100), 100) : 0;
              const color = pct >= 100 ? 'var(--green)' : pct >= 60 ? OLIVE : GOLD;
              return (
                <div key={g.id} style={{
                  background: '#fff', border: '1px solid var(--border)',
                  borderRadius: 12, padding: '1rem 1.25rem',
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                    <span style={{ fontWeight: 600 }}>{g.title}</span>
                    <span style={{ color, fontWeight: 800 }}>{pct}%</span>
                  </div>
                  <ProgressBar pct={pct} color={color} />
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', color: 'var(--muted)', marginTop: 6 }}>
                    <span>{g.metric}</span>
                    <span>{g.current_value ?? '—'} / {g.target_value}</span>
                  </div>
                  {g.deadline && (
                    <div style={{ fontSize: '0.73rem', color: 'var(--muted)', marginTop: 4 }}>Deadline: {g.deadline.slice(0, 10)}</div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Budgetrekommendation från analysagenten */}
      {insight?.insights?.budget_recommendation && (
        <div style={{
          background: 'rgba(74,82,31,0.06)', border: '1px solid rgba(74,82,31,0.25)',
          borderRadius: 12, padding: '1.1rem 1.4rem',
        }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 700, color: OLIVE, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 6 }}>
            Analysagentens budgetrekommendation
          </div>
          <div style={{ fontSize: '0.9rem', lineHeight: 1.55 }}>{insight.insights.budget_recommendation}</div>
        </div>
      )}

      {/* Meta Ads per kampanj */}
      <section>
        <h2 style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--muted)', marginBottom: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
          Meta Ads — budgeteffektivitet
        </h2>

        {/* Totals row */}
        {!loading && campaigns.length > 0 && (
          <div style={{ display: 'flex', gap: '0.85rem', flexWrap: 'wrap', marginBottom: '1.25rem' }}>
            {[
              { label: 'Total spend', value: fmt(totalSpend) },
              { label: 'Betald intäkt', value: fmt(totalRevenue) },
              { label: 'Blended ROAS', value: blendedRoas?.toFixed(2) ?? '—', color: roasColor(blendedRoas) },
              { label: 'Konverteringar', value: totalConversions ?? '—' },
            ].map(({ label, value, color }) => (
              <KpiChip key={label} label={label} value={value} color={color} />
            ))}
          </div>
        )}

        {loading ? (
          <div style={{ color: 'var(--muted)' }}>Laddar…</div>
        ) : campaigns.length === 0 ? (
          <div style={{ color: 'var(--muted)', fontSize: '0.9rem' }}>Ingen kampanjdata — kör Meta Ads-sync.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {[...campaigns].sort((a, b) => (b.roas || 0) - (a.roas || 0)).map(c => {
              const roasPct = Math.min(Math.round(((c.roas || 0) / 2) * 100), 100);
              return (
                <div key={c.campaign_id} style={{
                  background: '#fff', border: '1px solid var(--border)',
                  borderRadius: 12, padding: '1rem 1.25rem',
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                    <span style={{ fontWeight: 600, fontSize: '0.92rem' }}>{c.campaign_name}</span>
                    <span style={{ color: 'var(--muted)', fontSize: '0.82rem' }}>{fmt(c.spend)} spend</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--muted)', marginBottom: 4 }}>
                    <span>ROAS</span>
                    <span style={{ color: roasColor(c.roas), fontWeight: 700 }}>
                      {c.roas?.toFixed(2) ?? '—'} <span style={{ fontWeight: 400 }}>(mål: 2.0)</span>
                    </span>
                  </div>
                  <ProgressBar pct={roasPct} color={roasColor(c.roas)} />
                  <div style={{
                    display: 'flex', gap: '1.25rem', marginTop: 10,
                    fontSize: '0.78rem', color: 'var(--muted)', flexWrap: 'wrap',
                  }}>
                    <span>CTR: <b style={{ color: 'var(--text)' }}>{c.ctr?.toFixed(2)}%</b></span>
                    <span>CPC: <b style={{ color: 'var(--text)' }}>{c.cpc?.toFixed(2)} kr</b></span>
                    <span>Konv.: <b style={{ color: 'var(--text)' }}>{c.conversions}</b></span>
                    <span>Intäkt: <b style={{ color: 'var(--text)' }}>{fmt(c.purchase_value)}</b></span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Ej anslutna kanaler */}
      <section>
        <h2 style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--muted)', marginBottom: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
          Övriga kanaler
        </h2>
        <div style={{ display: 'flex', gap: '0.85rem', flexWrap: 'wrap' }}>
          {['google', 'tiktok'].map(ch => {
            const m = CHANNEL_META[ch];
            return (
              <div key={ch} style={{
                background: '#fff', border: '1px dashed var(--border)',
                borderRadius: 12, padding: '1rem 1.25rem', flex: 1, minWidth: 160,
                opacity: 0.6,
              }}>
                <div style={{ fontSize: '1.2rem', marginBottom: 6 }}>{m.icon}</div>
                <div style={{ fontWeight: 600, fontSize: '0.9rem', marginBottom: 4 }}>{m.label}</div>
                <div style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>Ej ansluten</div>
              </div>
            );
          })}

          {/* Email */}
          <div style={{
            background: '#fff', border: '2px dashed var(--border)',
            borderRadius: 12, padding: '1rem 1.25rem', flex: 2, minWidth: 200,
          }}>
            <div style={{ fontSize: '1.2rem', marginBottom: 6 }}>✉️</div>
            <div style={{ fontWeight: 600, fontSize: '0.9rem', marginBottom: 4 }}>E-postmarknadsföring</div>
            {goalNum > 0 ? (
              <div style={{ fontSize: '0.85rem', color: OLIVE, fontWeight: 600 }}>
                Mål: bidra med {fmt(goalNum * 0.15)} / mån utöver betald trafik
              </div>
            ) : (
              <div style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>Ange månadsmål för att se e-postmål</div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
