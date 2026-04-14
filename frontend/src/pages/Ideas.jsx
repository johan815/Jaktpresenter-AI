import React, { useEffect, useState } from 'react';
import { api } from '../lib/api.js';

const STATUS_COLOR = { new: 'var(--accent)', approved: 'var(--green)', rejected: 'var(--red)', draft: 'var(--yellow)' };

export default function Ideas() {
  const [ideas, setIdeas] = useState([]);

  useEffect(() => { api.ideas.list().then(setIdeas).catch(() => {}); }, []);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <h1 style={{ fontSize: '1.4rem', fontWeight: 700 }}>Ideer</h1>
      {ideas.length === 0 ? (
        <div style={{ color: 'var(--muted)' }}>Inga ideer an. Agenten genererar ideer automatiskt.</div>
      ) : ideas.map(idea => (
        <div key={idea.id} style={{
          background: 'var(--surface)', border: '1px solid var(--border)',
          borderRadius: 10, padding: '1rem',
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
            <span style={{ fontWeight: 600 }}>{idea.title}</span>
            <span style={{ fontSize: '0.75rem', color: STATUS_COLOR[idea.status] || 'var(--muted)' }}>
              {idea.status}
            </span>
          </div>
          <div style={{ color: 'var(--muted)', fontSize: '0.875rem' }}>{idea.description}</div>
          <div style={{ marginTop: 8, fontSize: '0.75rem', color: 'var(--muted)' }}>
            {idea.platform} · {idea.source} · {idea.created_at?.slice(0, 10)}
          </div>
        </div>
      ))}
    </div>
  );
}
