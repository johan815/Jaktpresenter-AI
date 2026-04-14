import React, { useEffect, useState } from 'react';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { api } from '../lib/api.js';

function StatCard({ label, value, sub, color }) {
  return (
    <div style={{
      background: 'var(--surface)', border: '1px solid var(--border)',
      borderRadius: 10, padding: '1.25rem', minWidth: 140,
    }}>
      <div style={{ color: 'var(--muted)', fontSize: '0.8rem', marginBottom: 4 }}>{label}</div>
      <div style={{ fontSize: '1.75rem', fontWeight: 700, color: color || 'var(--text)' }}>{value}</div>
      {sub && <div style={{ color: 'var(--muted)', fontSize: '0.75rem', marginTop: 2 }}>{sub}</div>}
    </div>
  );
}

export default function Dashboard() {
  const [revenue, setRevenue] = useState([]);
  const [goals, setGoals] = useState([]);

  useEffect(() => {
    api.revenue.list().then(setRevenue).catch(() => {});
    api.goals.list().then(setGoals).catch(() => {});
  }, []);

  const todayRev = revenue[0]?.revenue ?? 0;
  const todayOrders = revenue[0]?.orders ?? 0;
  const activeGoals = goals.filter(g => g.status === 'active').length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <h1 style={{ fontSize: '1.4rem', fontWeight: 700 }}>Dashboard</h1>

      <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
        <StatCard label="Omsattning idag" value={`${todayRev.toLocaleString('sv-SE')} kr`} color="var(--green)" />
        <StatCard label="Ordrar idag" value={todayOrders} />
        <StatCard label="Aktiva mal" value={activeGoals} />
        <StatCard label="Agenter" value="5" sub="alla aktiva" color="var(--accent)" />
      </div>

      <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, padding: '1.25rem' }}>
        <div style={{ marginBottom: '1rem', fontWeight: 600 }}>Omsattning senaste 30 dagarna</div>
        {revenue.length === 0 ? (
          <div style={{ color: 'var(--muted)', fontSize: '0.875rem' }}>Ingen data an. Koppla Shopify for att se statistik.</div>
        ) : (
          <ResponsiveContainer width="100%" height={200}>
            <LineChart data={[...revenue].reverse()}>
              <XAxis dataKey="date" tick={{ fontSize: 11, fill: 'var(--muted)' }} />
              <YAxis tick={{ fontSize: 11, fill: 'var(--muted)' }} />
              <Tooltip />
              <Line type="monotone" dataKey="revenue" stroke="var(--accent)" dot={false} strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>

      <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, padding: '1.25rem' }}>
        <div style={{ marginBottom: '1rem', fontWeight: 600 }}>Mal</div>
        {goals.length === 0 ? (
          <div style={{ color: 'var(--muted)', fontSize: '0.875rem' }}>Inga mal satta an.</div>
        ) : goals.map(g => (
          <div key={g.id} style={{ marginBottom: '0.75rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
              <span>{g.title}</span>
              <span style={{ color: 'var(--muted)', fontSize: '0.8rem' }}>
                {g.current_value} / {g.target_value} {g.metric}
              </span>
            </div>
            <div style={{ background: 'var(--border)', borderRadius: 4, height: 6 }}>
              <div style={{
                background: 'var(--accent)', borderRadius: 4, height: 6,
                width: `${Math.min(100, (g.current_value / g.target_value) * 100)}%`,
              }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
