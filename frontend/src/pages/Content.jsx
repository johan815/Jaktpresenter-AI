import React, { useEffect, useState } from 'react';
import { api } from '../lib/api.js';

export default function Content() {
  const [items, setItems] = useState([]);

  useEffect(() => { api.content.list().then(setItems).catch(() => {}); }, []);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <h1 style={{ fontSize: '1.4rem', fontWeight: 700 }}>Innehall</h1>
      {items.length === 0 ? (
        <div style={{ color: 'var(--muted)' }}>Inget innehall an. Content-agenten skapar inlagg baserat pa godkanda ideer.</div>
      ) : items.map(item => (
        <div key={item.id} style={{
          background: 'var(--surface)', border: '1px solid var(--border)',
          borderRadius: 10, padding: '1rem',
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
            <span style={{ fontWeight: 600 }}>{item.title || '(inget titel)'}</span>
            <span style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>{item.platform} · {item.type}</span>
          </div>
          <div style={{ color: 'var(--muted)', fontSize: '0.875rem', whiteSpace: 'pre-wrap' }}>{item.body}</div>
          <div style={{ marginTop: 8, fontSize: '0.75rem', color: 'var(--muted)' }}>
            Status: {item.status} · {item.created_at?.slice(0, 10)}
          </div>
        </div>
      ))}
    </div>
  );
}
