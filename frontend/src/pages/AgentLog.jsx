import React, { useEffect, useState } from 'react';
import { api } from '../lib/api.js';

const OLIVE = '#4A521F';

const STATUS_STYLE = {
  ok:      { color: '#2E7D32', bg: 'rgba(46,125,50,0.08)',   border: 'rgba(46,125,50,0.3)' },
  error:   { color: '#C62828', bg: 'rgba(198,40,40,0.08)',   border: 'rgba(198,40,40,0.3)' },
  partial: { color: '#B8860B', bg: 'rgba(184,134,11,0.08)',  border: 'rgba(184,134,11,0.3)' },
};
const AGENT_COLOR = {
  analyst:              OLIVE,
  'meta-organic-sync':  '#E1306C',
  'shopify-sync':       '#2E7D32',
  'meta-ads-sync':      '#1877F2',
  cron:                 '#B8860B',
};

function LogEntry({ log }) {
  const [open, setOpen] = useState(false);
  let output = log.output || '';
  let parsed = null;
  try { parsed = JSON.parse(output); } catch { /* raw */ }

  const preview = parsed?.summary ?? parsed?.insights?.summary ?? output.slice(0, 120);
  const st = STATUS_STYLE[log.status] || { color: '#9CA3AF', bg: '#F9F9F9', border: '#E5E5DC' };

  return (
    <div style={{
      background: '#fff', border: '1px solid var(--border)',
      borderRadius: 12, overflow: 'hidden',
    }}>
      <button
        onClick={() => setOpen(o => !o)}
        style={{
          width: '100%', background: 'none', border: 'none', cursor: 'pointer',
          padding: '0.9rem 1.25rem', textAlign: 'left',
          display: 'flex', alignItems: 'flex-start', gap: '0.85rem',
        }}
      >
        {/* Status dot */}
        <span style={{
          width: 9, height: 9, borderRadius: '50%', flexShrink: 0, marginTop: 6,
          background: st.color,
        }} />

        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap', marginBottom: 3 }}>
            <span style={{ fontWeight: 700, fontSize: '0.82rem', color: AGENT_COLOR[log.agent] || OLIVE }}>
              [{log.agent}]
            </span>
            <span style={{ fontSize: '0.82rem', color: 'var(--muted)' }}>{log.action}</span>
            <span style={{
              fontSize: '0.68rem', padding: '1px 7px', borderRadius: 99,
              color: st.color, border: `1px solid ${st.border}`, background: st.bg,
            }}>{log.status}</span>
            {log.duration_ms && (
              <span style={{ fontSize: '0.68rem', color: 'var(--muted)', marginLeft: 'auto' }}>
                {log.duration_ms > 60000
                  ? `${(log.duration_ms / 60000).toFixed(1)} min`
                  : `${(log.duration_ms / 1000).toFixed(1)}s`}
              </span>
            )}
          </div>
          {preview && (
            <div style={{
              fontSize: '0.78rem', color: 'var(--muted)',
              overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
            }}>
              {typeof preview === 'string' ? preview : JSON.stringify(preview).slice(0, 120)}
            </div>
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 2, flexShrink: 0 }}>
          <span style={{ fontSize: '0.7rem', color: 'var(--muted)', whiteSpace: 'nowrap' }}>
            {log.created_at ? new Date(log.created_at).toLocaleString('sv-SE', { dateStyle: 'short', timeStyle: 'short' }) : ''}
          </span>
          <span style={{ color: 'var(--muted)', fontSize: '0.78rem' }}>{open ? '▲' : '▼'}</span>
        </div>
      </button>

      {open && (
        <div style={{
          borderTop: '1px solid var(--border)', padding: '0.9rem 1.25rem',
          fontFamily: 'monospace', fontSize: '0.76rem', color: '#374151',
          whiteSpace: 'pre-wrap', wordBreak: 'break-word',
          maxHeight: 400, overflowY: 'auto',
          background: '#FAFAF5',
        }}>
          {parsed ? JSON.stringify(parsed, null, 2) : output}
        </div>
      )}
    </div>
  );
}

export default function AgentLog() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('');

  useEffect(() => {
    api.agentLog.list()
      .then(d => { setLogs(d || []); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  const agents = [...new Set(logs.map(l => l.agent))];
  const visible = filter ? logs.filter(l => l.agent === filter) : logs;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
        <h1 style={{ fontSize: '1.3rem', fontWeight: 800, margin: 0 }}>Agentlogg</h1>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button
            onClick={() => setFilter('')}
            style={{
              background: !filter ? OLIVE : '#fff',
              border: `1px solid ${!filter ? OLIVE : 'var(--border)'}`,
              color: !filter ? '#fff' : 'var(--muted)',
              padding: '0.3rem 0.75rem', borderRadius: 6, fontSize: '0.78rem',
            }}
          >Alla</button>
          {agents.map(a => (
            <button key={a} onClick={() => setFilter(a)} style={{
              background: filter === a ? OLIVE : '#fff',
              border: `1px solid ${filter === a ? OLIVE : 'var(--border)'}`,
              color: filter === a ? '#fff' : 'var(--muted)',
              padding: '0.3rem 0.75rem', borderRadius: 6, fontSize: '0.78rem',
            }}>{a}</button>
          ))}
        </div>
      </div>

      {/* Stats row */}
      {!loading && logs.length > 0 && (
        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
          {[
            { label: 'Totalt', value: logs.length },
            { label: 'OK', value: logs.filter(l => l.status === 'ok').length, color: '#2E7D32' },
            { label: 'Fel', value: logs.filter(l => l.status === 'error').length, color: '#C62828' },
            { label: 'Partiell', value: logs.filter(l => l.status === 'partial').length, color: '#B8860B' },
          ].map(({ label, value, color }) => (
            <div key={label} style={{
              background: '#fff', border: '1px solid var(--border)',
              borderRadius: 9, padding: '0.55rem 1rem', fontSize: '0.82rem',
            }}>
              <span style={{ color: 'var(--muted)' }}>{label}: </span>
              <span style={{ fontWeight: 700, color: color || 'var(--text)' }}>{value}</span>
            </div>
          ))}
        </div>
      )}

      {loading ? (
        <div style={{ color: 'var(--muted)' }}>Laddar…</div>
      ) : visible.length === 0 ? (
        <div style={{
          background: '#fff', border: '1px solid var(--border)',
          borderRadius: 12, padding: '2rem', textAlign: 'center', color: 'var(--muted)',
        }}>Ingen logg ännu.</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
          {visible.map(log => <LogEntry key={log.id} log={log} />)}
        </div>
      )}
    </div>
  );
}
