import React, { useEffect, useState } from 'react';
import Overview from './pages/Overview.jsx';
import GoalsBudget from './pages/GoalsBudget.jsx';
import Channels from './pages/Channels.jsx';
import ContentIdeas from './pages/ContentIdeas.jsx';
import AgentLog from './pages/AgentLog.jsx';
import { api } from './lib/api.js';

const NAV = [
  { id: 'overview', label: 'Översikt' },
  { id: 'goals',    label: '🎯 Mål & Budget' },
  { id: 'channels', label: 'Kanaler' },
  { id: 'content',  label: '🎬 Content & Idéer' },
  { id: 'agents',   label: 'Agenter' },
];

export default function App() {
  const [page, setPage] = useState('overview');
  const [score, setScore] = useState(null);

  useEffect(() => {
    api.insights.list(1)
      .then(rows => { if (rows?.[0]?.insights?.score?.overall) setScore(rows[0].insights.score.overall); })
      .catch(() => {});
  }, []);

  const scoreColor = score == null ? '#fff' : score >= 7 ? '#86efac' : score >= 4 ? '#fde68a' : '#fca5a5';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
      {/* Header */}
      <header style={{
        background: 'var(--header)',
        color: '#fff',
        padding: '0.9rem 2rem',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '1rem',
        flexShrink: 0,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <span style={{ fontSize: '1.6rem' }}>🦌</span>
          <span style={{ fontWeight: 800, fontSize: '1rem', letterSpacing: '-0.01em' }}>
            Jaktpresenter.se AI Marknadsteam
          </span>
        </div>
        {score != null && (
          <div style={{
            display: 'flex', alignItems: 'center', gap: '0.5rem',
            background: 'rgba(255,255,255,0.12)', borderRadius: 8,
            padding: '0.35rem 0.85rem',
          }}>
            <span style={{ fontSize: '0.75rem', opacity: 0.8 }}>Brand DNA</span>
            <span style={{ fontWeight: 800, fontSize: '1.1rem', color: scoreColor }}>{score}</span>
            <span style={{ fontSize: '0.7rem', opacity: 0.7 }}>/10</span>
          </div>
        )}
      </header>

      {/* Tab bar */}
      <nav style={{
        background: 'var(--surface)',
        borderBottom: '1px solid var(--border)',
        padding: '0 2rem',
        display: 'flex',
        gap: '0',
        flexShrink: 0,
      }}>
        {NAV.map(({ id, label }) => (
          <button
            key={id}
            onClick={() => setPage(id)}
            style={{
              background: 'none',
              border: 'none',
              borderBottom: page === id ? '2px solid var(--accent)' : '2px solid transparent',
              color: page === id ? 'var(--accent)' : 'var(--muted)',
              fontWeight: page === id ? 700 : 400,
              fontSize: '0.9rem',
              padding: '0.85rem 1.25rem',
              borderRadius: 0,
              cursor: 'pointer',
              transition: 'color 0.15s',
            }}
          >{label}</button>
        ))}
      </nav>

      {/* Page content */}
      <main style={{
        flex: 1,
        padding: '2rem',
        maxWidth: 980,
        width: '100%',
        margin: '0 auto',
        alignSelf: 'flex-start',
        minWidth: 0,
      }}>
        {page === 'overview'  && <Overview />}
        {page === 'goals'     && <GoalsBudget />}
        {page === 'channels'  && <Channels />}
        {page === 'content'   && <ContentIdeas />}
        {page === 'agents'    && <AgentLog />}
      </main>
    </div>
  );
}
