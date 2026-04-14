import React, { useEffect, useState } from 'react';
import { api } from '../lib/api.js';

const OLIVE = '#4A521F';

// Priority classification based on insight topic keywords
function priorityOf(ins) {
  const t = (ins.topic || '').toLowerCase();
  const w = (ins.what || '').toLowerCase();
  if (t.includes('varning') || t.includes('problem') || t.includes('negativ') || w.includes('sjunker') || w.includes('minskar')) return 'high';
  if (t.includes('möjlighet') || t.includes('positiv') || w.includes('ökar') || w.includes('bäst')) return 'positive';
  return 'medium';
}

const PRIORITY = {
  high:     { border: 'rgba(198,40,40,0.35)',  bg: 'rgba(198,40,40,0.05)',   dot: '#C62828', label: 'Hög prioritet' },
  medium:   { border: 'rgba(184,134,11,0.35)', bg: 'rgba(184,134,11,0.05)',  dot: '#B8860B', label: 'Medel' },
  positive: { border: 'rgba(46,125,50,0.35)',  bg: 'rgba(46,125,50,0.05)',   dot: '#2E7D32', label: 'Positivt' },
};

const SCORE_COLOR = n => n >= 7 ? '#2E7D32' : n >= 4 ? '#B8860B' : '#C62828';

const STATUS_OPTIONS = ['Förslag', 'Agerar', 'Klart'];
const STATUS_COLOR = { Förslag: '#9CA3AF', Agerar: '#B8860B', Klart: '#2E7D32' };

function InsightCard({ insight }) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState('Förslag');
  const p = PRIORITY[priorityOf(insight)] || PRIORITY.medium;

  return (
    <div style={{
      background: p.bg, border: `1px solid ${p.border}`,
      borderRadius: 12, overflow: 'hidden',
    }}>
      <button
        onClick={() => setOpen(o => !o)}
        style={{
          width: '100%', textAlign: 'left', background: 'none', border: 'none',
          padding: '1rem 1.25rem', cursor: 'pointer', display: 'flex',
          justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem',
        }}
      >
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: 5, flexWrap: 'wrap' }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: p.dot, flexShrink: 0 }} />
            <span style={{
              fontSize: '0.68rem', fontWeight: 700, textTransform: 'uppercase',
              letterSpacing: '0.07em', color: p.dot,
            }}>{insight.topic}</span>
            <span style={{
              fontSize: '0.65rem', padding: '1px 8px', borderRadius: 99,
              color: STATUS_COLOR[status] || '#9CA3AF',
              border: `1px solid ${STATUS_COLOR[status] || '#E5E5DC'}`,
              background: '#fff',
            }}>{status}</span>
          </div>
          <div style={{ fontWeight: 600, fontSize: '0.92rem', lineHeight: 1.4 }}>
            {insight.what?.slice(0, 140)}{(insight.what?.length > 140) ? '…' : ''}
          </div>
        </div>
        <span style={{ color: 'var(--muted)', flexShrink: 0, fontSize: '0.8rem' }}>{open ? '▲' : '▼'}</span>
      </button>

      {open && (
        <div style={{ borderTop: `1px solid ${p.border}`, padding: '1rem 1.25rem', background: 'rgba(255,255,255,0.6)' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {insight.what && (
              <div>
                <div style={{ fontSize: '0.72rem', color: 'var(--muted)', marginBottom: 5, textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 600 }}>Vad händer</div>
                <div style={{ fontSize: '0.9rem', lineHeight: 1.6 }}>{insight.what}</div>
              </div>
            )}
            {insight.why && (
              <div>
                <div style={{ fontSize: '0.72rem', color: 'var(--muted)', marginBottom: 5, textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 600 }}>Varför det spelar roll</div>
                <div style={{ fontSize: '0.9rem', lineHeight: 1.6, color: '#374151' }}>{insight.why}</div>
              </div>
            )}
            {insight.action && (
              <div style={{
                background: 'rgba(74,82,31,0.08)', border: '1px solid rgba(74,82,31,0.2)',
                borderRadius: 9, padding: '0.75rem 1rem',
              }}>
                <div style={{ fontSize: '0.72rem', color: OLIVE, marginBottom: 5, textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 700 }}>Åtgärd</div>
                <div style={{ fontSize: '0.9rem', lineHeight: 1.6 }}>{insight.action}</div>
              </div>
            )}
            {/* Status selector */}
            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
              <span style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>Status:</span>
              {STATUS_OPTIONS.map(s => (
                <button
                  key={s}
                  onClick={() => setStatus(s)}
                  style={{
                    fontSize: '0.75rem', padding: '3px 10px', borderRadius: 6,
                    background: status === s ? STATUS_COLOR[s] : '#fff',
                    border: `1px solid ${status === s ? STATUS_COLOR[s] : 'var(--border)'}`,
                    color: status === s ? '#fff' : STATUS_COLOR[s],
                    fontWeight: status === s ? 700 : 400,
                  }}
                >{s}</button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function Channels() {
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);

  const load = () => {
    setLoading(true);
    api.insights.list(3).then(rows => {
      setEntries(rows || []);
      setLoading(false);
    }).catch(() => setLoading(false));
  };

  useEffect(load, []);

  const handleRun = async () => {
    setRunning(true);
    try { await api.insights.run(30); load(); }
    catch { /* silent */ }
    finally { setRunning(false); }
  };

  const latest = entries[0];
  const insights = latest?.insights?.insights || [];
  const score = latest?.insights?.score;
  const alerts = latest?.insights?.alerts || [];
  const opportunities = latest?.insights?.opportunities || [];

  // Sort: high priority first
  const sorted = [...insights].sort((a, b) => {
    const order = { high: 0, medium: 1, positive: 2 };
    return (order[priorityOf(a)] ?? 1) - (order[priorityOf(b)] ?? 1);
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h1 style={{ fontSize: '1.3rem', fontWeight: 800, margin: 0 }}>Kanaler & Insikter</h1>
        <button
          onClick={handleRun}
          disabled={running}
          className="primary"
          style={{ opacity: running ? 0.6 : 1, cursor: running ? 'not-allowed' : 'pointer' }}
        >{running ? 'Analyserar…' : 'Kör ny analys'}</button>
      </div>

      {loading ? (
        <div style={{ color: 'var(--muted)' }}>Laddar…</div>
      ) : !latest ? (
        <div style={{
          background: '#fff', border: '1px solid var(--border)',
          borderRadius: 12, padding: '2rem', textAlign: 'center', color: 'var(--muted)',
        }}>
          Ingen analys ännu. Klicka "Kör ny analys" för att starta.
        </div>
      ) : (
        <>
          {/* Summary + Score */}
          <div style={{
            background: '#fff', border: '1px solid var(--border)',
            borderRadius: 12, padding: '1.25rem 1.5rem',
            display: 'flex', gap: '1.5rem', flexWrap: 'wrap', alignItems: 'flex-start',
          }}>
            <div style={{ flex: 1, minWidth: 200 }}>
              <div style={{ fontSize: '0.72rem', color: 'var(--muted)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                {latest.created_at ? new Date(latest.created_at).toLocaleString('sv-SE', { dateStyle: 'short', timeStyle: 'short' }) : ''}
                {latest.insights?.period ? ` · ${latest.insights.period}` : ''}
              </div>
              <div style={{ lineHeight: 1.65, fontSize: '0.92rem' }}>{latest.insights?.summary}</div>
            </div>
            {score && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', minWidth: 160, flexShrink: 0 }}>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.4rem' }}>
                  <span style={{ fontSize: '2.8rem', fontWeight: 900, color: SCORE_COLOR(score.overall), lineHeight: 1 }}>
                    {score.overall}
                  </span>
                  <span style={{ color: 'var(--muted)', fontSize: '0.85rem' }}>/10</span>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                  {score.revenue_trend && (
                    <span style={{ fontSize: '0.72rem', padding: '3px 8px', borderRadius: 99, background: '#F0EFE8', color: 'var(--text)' }}>
                      {{ up: '↑ Uppåt', down: '↓ Nedåt', stable: '→ Stabilt' }[score.revenue_trend] || score.revenue_trend}
                    </span>
                  )}
                  {score.ads_efficiency && (
                    <span style={{
                      fontSize: '0.72rem', padding: '3px 8px', borderRadius: 99, background: '#F0EFE8',
                      color: { good: '#2E7D32', ok: '#B8860B', poor: '#C62828' }[score.ads_efficiency] || 'var(--text)',
                    }}>
                      Ads: {{ good: 'Bra', ok: 'OK', poor: 'Svag' }[score.ads_efficiency] || score.ads_efficiency}
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Alerts */}
          {alerts.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {alerts.map((a, i) => (
                <div key={i} style={{
                  background: 'rgba(198,40,40,0.07)', border: '1px solid rgba(198,40,40,0.25)',
                  borderRadius: 9, padding: '0.65rem 1rem', fontSize: '0.875rem',
                }}>
                  <span style={{ color: '#C62828', marginRight: 8 }}>⚠</span>{a}
                </div>
              ))}
            </div>
          )}

          {/* Insights */}
          {sorted.length > 0 && (
            <section>
              <h2 style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--muted)', marginBottom: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Insikter ({sorted.length})
              </h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                {sorted.map((ins, i) => <InsightCard key={i} insight={ins} />)}
              </div>
            </section>
          )}

          {/* Opportunities */}
          {opportunities.length > 0 && (
            <section>
              <h2 style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--muted)', marginBottom: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Möjligheter
              </h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {opportunities.map((o, i) => (
                  <div key={i} style={{
                    background: 'rgba(46,125,50,0.06)', border: '1px solid rgba(46,125,50,0.22)',
                    borderRadius: 9, padding: '0.65rem 1rem', fontSize: '0.875rem',
                  }}>
                    <span style={{ color: '#2E7D32', marginRight: 8 }}>→</span>{o}
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
