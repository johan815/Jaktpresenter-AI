import React, { useEffect, useState } from 'react';
import { api } from '../lib/api.js';

const OLIVE = '#4A521F';
const GOLD  = '#B8860B';

const PLATFORM_COLOR = { instagram: '#E1306C', facebook: '#1877F2' };
const TYPE_COLOR = { reel: OLIVE, video: OLIVE, image: '#2E7D32', carousel: GOLD, text: '#9CA3AF' };

const STEPS = [
  { id: 'bank',      label: 'Idébank' },
  { id: 'develop',   label: 'Utveckling' },
  { id: 'ready',     label: 'Redo att skapa' },
  { id: 'published', label: 'Publicerat' },
  { id: 'results',   label: 'Resultat' },
];

// Status → pipeline step mapping
const STATUS_TO_STEP = {
  new:       'bank',
  draft:     'develop',
  approved:  'ready',
  published: 'published',
  done:      'results',
};
const STEP_TO_STATUS = Object.fromEntries(Object.entries(STATUS_TO_STEP).map(([k, v]) => [v, k]));

function Badge({ children, color, bg }) {
  return (
    <span style={{
      fontSize: '0.68rem', fontWeight: 700, padding: '2px 8px',
      borderRadius: 99, background: bg || 'transparent',
      border: `1px solid ${color}`, color,
      textTransform: 'capitalize',
    }}>{children}</span>
  );
}

function IdeaCard({ idea, onMove, onDelete }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div style={{
      background: '#fff', border: '1px solid var(--border)',
      borderRadius: 12, overflow: 'hidden',
    }}>
      <div
        style={{ padding: '1rem 1.25rem', cursor: 'pointer' }}
        onClick={() => setExpanded(e => !e)}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 600, fontSize: '0.92rem', marginBottom: 4 }}>{idea.title}</div>
            {idea.description && (
              <div style={{ fontSize: '0.82rem', color: 'var(--muted)', lineHeight: 1.5 }}>
                {expanded ? idea.description : idea.description.slice(0, 100) + (idea.description.length > 100 ? '…' : '')}
              </div>
            )}
          </div>
          <span style={{ color: 'var(--muted)', fontSize: '0.8rem', flexShrink: 0 }}>{expanded ? '▲' : '▼'}</span>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', marginTop: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          {idea.platform && <Badge color={PLATFORM_COLOR[idea.platform] || '#9CA3AF'}>{idea.platform}</Badge>}
          {idea.source && <Badge color="#9CA3AF">Källa: {idea.source}</Badge>}
          {idea.created_at && (
            <span style={{ fontSize: '0.7rem', color: 'var(--muted)', marginLeft: 'auto' }}>
              {idea.created_at.slice(0, 10)}
            </span>
          )}
        </div>
      </div>

      {expanded && (
        <div style={{
          borderTop: '1px solid var(--border)', padding: '0.75rem 1.25rem',
          background: '#FAFAF5', display: 'flex', gap: '0.5rem', flexWrap: 'wrap',
        }}>
          {onMove && onMove.next && (
            <button
              className="primary"
              style={{ fontSize: '0.78rem', padding: '4px 12px' }}
              onClick={() => onMove('next')}
            >{onMove.nextLabel || 'Flytta framåt →'}</button>
          )}
          {onMove && onMove.prev && (
            <button
              style={{ fontSize: '0.78rem', padding: '4px 12px' }}
              onClick={() => onMove('prev')}
            >← Bakåt</button>
          )}
          {idea.status === 'new' && (
            <>
              <button style={{ fontSize: '0.78rem', padding: '4px 12px', borderColor: '#2E7D32', color: '#2E7D32' }}
                onClick={() => onMove && onMove('approve')}>✓ Godkänn</button>
              <button style={{ fontSize: '0.78rem', padding: '4px 12px', borderColor: GOLD, color: GOLD }}
                onClick={() => onMove && onMove('develop')}>Utveckla</button>
              <button style={{ fontSize: '0.78rem', padding: '4px 12px', borderColor: OLIVE, color: OLIVE }}
                onClick={() => onMove && onMove('brand')}>🦌 Brand</button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function PostCard({ post }) {
  const eng = post.engagement_rate != null
    ? `${post.engagement_rate}% ER`
    : (post.likes > 0 ? `${post.likes + post.comments + (post.shares || 0)} interact.` : null);

  return (
    <div style={{
      background: '#fff', border: '1px solid var(--border)',
      borderRadius: 12, padding: '1rem 1.25rem',
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, gap: '0.5rem' }}>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <span style={{
            fontSize: '0.68rem', fontWeight: 700, padding: '2px 8px', borderRadius: 99,
            background: PLATFORM_COLOR[post.platform] || '#9CA3AF', color: '#fff', textTransform: 'capitalize',
          }}>{post.platform}</span>
          <span style={{
            fontSize: '0.68rem', fontWeight: 600, padding: '2px 8px', borderRadius: 99,
            border: `1px solid ${TYPE_COLOR[post.post_type] || '#9CA3AF'}`,
            color: TYPE_COLOR[post.post_type] || 'var(--muted)', textTransform: 'capitalize',
          }}>{post.post_type}</span>
        </div>
        <span style={{ fontSize: '0.73rem', color: 'var(--muted)', whiteSpace: 'nowrap' }}>
          {post.published_at?.slice(0, 10)}
        </span>
      </div>
      <div style={{ fontSize: '0.92rem', fontWeight: 600, lineHeight: 1.45, marginBottom: 8 }}>
        {post.hook || post.caption?.slice(0, 100) || '(ingen hook)'}
      </div>
      <div style={{ display: 'flex', gap: '0.85rem', fontSize: '0.78rem', color: 'var(--muted)', flexWrap: 'wrap' }}>
        {post.likes > 0    && <span>❤ {post.likes}</span>}
        {post.comments > 0 && <span>💬 {post.comments}</span>}
        {post.shares > 0   && <span>↗ {post.shares}</span>}
        {post.saves > 0    && <span>🔖 {post.saves}</span>}
        {post.reach > 0    && <span>👁 {post.reach.toLocaleString('sv-SE')}</span>}
        {post.video_duration > 0 && <span>⏱ {Math.round(post.video_duration)}s</span>}
        {post.retention_rate > 0 && <span>📊 {post.retention_rate}%</span>}
        {eng && <span style={{ color: OLIVE, fontWeight: 700, marginLeft: 'auto' }}>{eng}</span>}
      </div>
      {post.permalink && (
        <a href={post.permalink} target="_blank" rel="noreferrer"
          style={{ fontSize: '0.73rem', color: OLIVE, display: 'block', marginTop: 8 }}>
          Visa inlägg →
        </a>
      )}
    </div>
  );
}

export default function ContentIdeas() {
  const [step, setStep] = useState('bank');
  const [ideas, setIdeas] = useState([]);
  const [posts, setPosts] = useState([]);
  const [platform, setPlatform] = useState('');
  const [postType, setPostType] = useState('');
  const [loading, setLoading] = useState(true);
  const [postsLoading, setPostsLoading] = useState(false);
  // New idea form
  const [showForm, setShowForm] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newPlatform, setNewPlatform] = useState('');
  const [saving, setSaving] = useState(false);

  const loadIdeas = () =>
    api.ideas.list().then(d => setIdeas(d || [])).catch(() => {});

  const loadPosts = () => {
    setPostsLoading(true);
    api.meta.organicPosts({ platform: platform || undefined, days: 90, limit: 100, post_type: postType || undefined })
      .then(d => { setPosts(d || []); setPostsLoading(false); })
      .catch(() => setPostsLoading(false));
  };

  useEffect(() => {
    setLoading(true);
    Promise.all([
      api.ideas.list().catch(() => []),
      api.meta.organicPosts({ days: 90, limit: 100 }).catch(() => []),
    ]).then(([ideasData, postsData]) => {
      setIdeas(ideasData || []);
      setPosts(postsData || []);
      setLoading(false);
    });
  }, []);

  useEffect(() => { if (step === 'results') loadPosts(); }, [platform, postType]);

  const ideasInStep = (s) => ideas.filter(i => (STATUS_TO_STEP[i.status] || 'bank') === s);

  const moveIdea = async (idea, dir) => {
    const statusMap = {
      next:    { new: 'draft', draft: 'approved', approved: 'published', published: 'done' },
      prev:    { draft: 'new', approved: 'draft', published: 'approved', done: 'published' },
      approve: { new: 'approved' },
      develop: { new: 'draft' },
      brand:   { new: 'draft' },
    };
    const nextStatus = statusMap[dir]?.[idea.status];
    if (!nextStatus) return;
    try {
      await api.ideas.update(idea.id, { status: nextStatus });
      loadIdeas();
    } catch { /* silent */ }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setSaving(true);
    try {
      await api.ideas.create({ title: newTitle.trim(), description: newDesc.trim(), platform: newPlatform || undefined, source: 'manual' });
      setNewTitle(''); setNewDesc(''); setNewPlatform(''); setShowForm(false);
      loadIdeas();
    } catch { /* silent */ } finally { setSaving(false); }
  };

  const sortedPosts = [...posts].sort((a, b) => {
    const scoreA = (a.engagement_rate ?? 0) || (a.likes + a.comments + (a.shares || 0));
    const scoreB = (b.engagement_rate ?? 0) || (b.likes + b.comments + (b.shares || 0));
    return scoreB - scoreA;
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <h1 style={{ fontSize: '1.3rem', fontWeight: 800, margin: 0 }}>Content & Idéer</h1>

      {/* Pipeline steps */}
      <div style={{
        display: 'flex', background: '#fff', border: '1px solid var(--border)',
        borderRadius: 12, overflow: 'hidden',
      }}>
        {STEPS.map((s, i) => {
          const count = s.id === 'results' ? sortedPosts.length : ideasInStep(s.id).length;
          const active = step === s.id;
          return (
            <button
              key={s.id}
              onClick={() => setStep(s.id)}
              style={{
                flex: 1, background: 'none', border: 'none',
                borderRight: i < STEPS.length - 1 ? '1px solid var(--border)' : 'none',
                borderBottom: active ? `3px solid ${OLIVE}` : '3px solid transparent',
                color: active ? OLIVE : 'var(--muted)',
                fontWeight: active ? 700 : 400,
                fontSize: '0.82rem',
                padding: '0.85rem 0.5rem',
                borderRadius: 0, cursor: 'pointer',
                transition: 'color 0.15s',
                textAlign: 'center',
              }}
            >
              {s.label}
              {count > 0 && (
                <span style={{
                  marginLeft: 5, background: active ? OLIVE : '#E5E5DC',
                  color: active ? '#fff' : 'var(--muted)',
                  fontSize: '0.65rem', padding: '1px 6px', borderRadius: 99, fontWeight: 700,
                }}>{count}</span>
              )}
            </button>
          );
        })}
      </div>

      {/* Step: Idébank */}
      {step === 'bank' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>
              Agentförslag och egna idéer att utvärdera
            </div>
            <button className="primary" style={{ fontSize: '0.8rem', padding: '5px 12px' }}
              onClick={() => setShowForm(f => !f)}>+ Ny idé</button>
          </div>

          {showForm && (
            <form onSubmit={handleCreate} style={{
              background: '#fff', border: '1px solid var(--border)',
              borderRadius: 12, padding: '1.25rem',
              display: 'flex', flexDirection: 'column', gap: '0.75rem',
            }}>
              <input
                value={newTitle}
                onChange={e => setNewTitle(e.target.value)}
                placeholder="Idétitel (t.ex. 'Reel: Bästa julklappen för jägaren')"
                required
                style={{
                  border: '1px solid var(--border)', borderRadius: 8,
                  padding: '0.6rem 0.85rem', width: '100%', background: 'var(--bg)',
                  color: 'var(--text)', outline: 'none',
                }}
              />
              <textarea
                value={newDesc}
                onChange={e => setNewDesc(e.target.value)}
                placeholder="Beskrivning, hook-idé, koncept… (valfritt)"
                rows={3}
                style={{
                  border: '1px solid var(--border)', borderRadius: 8,
                  padding: '0.6rem 0.85rem', width: '100%', background: 'var(--bg)',
                  color: 'var(--text)', outline: 'none', resize: 'vertical',
                }}
              />
              <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
                <select value={newPlatform} onChange={e => setNewPlatform(e.target.value)}
                  style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '0.5rem 0.75rem', background: 'var(--bg)', color: 'var(--text)' }}>
                  <option value="">Alla plattformar</option>
                  <option value="instagram">Instagram</option>
                  <option value="facebook">Facebook</option>
                </select>
                <button type="submit" className="primary" disabled={saving} style={{ padding: '0.5rem 1.1rem' }}>
                  {saving ? 'Sparar…' : 'Spara idé'}
                </button>
                <button type="button" onClick={() => setShowForm(false)} style={{ padding: '0.5rem 0.75rem' }}>Avbryt</button>
              </div>
            </form>
          )}

          {loading ? (
            <div style={{ color: 'var(--muted)' }}>Laddar…</div>
          ) : ideasInStep('bank').length === 0 ? (
            <div style={{ color: 'var(--muted)', fontSize: '0.9rem', padding: '1rem 0' }}>
              Inga idéer i banken ännu. Kör analysagenten eller lägg till manuellt.
            </div>
          ) : (
            ideasInStep('bank').map(idea => (
              <IdeaCard
                key={idea.id}
                idea={idea}
                onMove={Object.assign(
                  (dir) => moveIdea(idea, dir),
                  { next: true, nextLabel: 'Flytta till Utveckling →', prev: false }
                )}
              />
            ))
          )}
        </div>
      )}

      {/* Step: Utveckling */}
      {step === 'develop' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>
            Idéer under utveckling — skriv hook, story, copy och CTA
          </div>
          {loading ? (
            <div style={{ color: 'var(--muted)' }}>Laddar…</div>
          ) : ideasInStep('develop').length === 0 ? (
            <div style={{ color: 'var(--muted)', fontSize: '0.9rem', padding: '1rem 0' }}>
              Inga idéer under utveckling. Flytta idéer från Idébanken.
            </div>
          ) : (
            ideasInStep('develop').map(idea => (
              <div key={idea.id} style={{
                background: '#fff', border: '1px solid var(--border)',
                borderRadius: 12, padding: '1.25rem',
              }}>
                <div style={{ fontWeight: 700, fontSize: '0.95rem', marginBottom: '1rem' }}>{idea.title}</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  {[
                    { label: 'Hook', placeholder: 'Öppningsbild/mening som stoppar scrollen…' },
                    { label: 'Story', placeholder: 'Berättelsen — problem, lösning, känsla…' },
                    { label: 'Copy', placeholder: 'Bildtext / caption…' },
                    { label: 'CTA', placeholder: 'Uppmaning — swipe up, länk i bio, kommentera…' },
                    { label: 'Bildförslag', placeholder: 'Miljö, rekvisita, angle, ljussättning…' },
                  ].map(({ label, placeholder }) => (
                    <div key={label}>
                      <div style={{ fontSize: '0.72rem', fontWeight: 700, color: OLIVE, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 5 }}>{label}</div>
                      <textarea
                        placeholder={placeholder}
                        rows={2}
                        style={{
                          width: '100%', border: '1px solid var(--border)', borderRadius: 8,
                          padding: '0.55rem 0.75rem', background: 'var(--bg)', color: 'var(--text)',
                          resize: 'vertical', outline: 'none', fontSize: '0.875rem',
                        }}
                      />
                    </div>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1rem' }}>
                  <button className="primary" style={{ fontSize: '0.8rem' }}
                    onClick={() => moveIdea(idea, 'next')}>Redo att skapa →</button>
                  <button style={{ fontSize: '0.8rem' }}
                    onClick={() => moveIdea(idea, 'prev')}>← Tillbaka</button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Step: Redo att skapa */}
      {step === 'ready' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>
            Kompletta briefs redo för produktion
          </div>
          {loading ? (
            <div style={{ color: 'var(--muted)' }}>Laddar…</div>
          ) : ideasInStep('ready').length === 0 ? (
            <div style={{ color: 'var(--muted)', fontSize: '0.9rem', padding: '1rem 0' }}>
              Inga briefs redo. Flytta idéer från Utveckling.
            </div>
          ) : (
            ideasInStep('ready').map(idea => (
              <div key={idea.id} style={{
                background: '#fff', border: `2px solid rgba(74,82,31,0.3)`,
                borderRadius: 12, padding: '1.25rem',
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1rem' }}>
                  <span style={{ fontWeight: 700, fontSize: '0.95rem' }}>{idea.title}</span>
                  <Badge color={OLIVE} bg="rgba(74,82,31,0.08)">Brief klar</Badge>
                </div>
                {idea.description && (
                  <div style={{ fontSize: '0.875rem', color: '#374151', lineHeight: 1.6, marginBottom: '1rem' }}>{idea.description}</div>
                )}
                {/* Shot list placeholder */}
                <div style={{
                  background: '#FAFAF5', border: '1px dashed var(--border)',
                  borderRadius: 8, padding: '0.85rem 1rem', marginBottom: '1rem',
                }}>
                  <div style={{ fontSize: '0.72rem', fontWeight: 700, color: OLIVE, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8 }}>Shot List</div>
                  {[1, 2, 3].map(n => (
                    <div key={n} style={{ display: 'flex', gap: '0.5rem', marginBottom: 6, alignItems: 'flex-start' }}>
                      <span style={{ fontSize: '0.75rem', color: GOLD, fontWeight: 700, flexShrink: 0 }}>#{n}</span>
                      <input placeholder={`Shot ${n} — beskriv klippet…`}
                        style={{
                          flex: 1, border: '1px solid var(--border)', borderRadius: 6,
                          padding: '4px 8px', background: '#fff', color: 'var(--text)', fontSize: '0.82rem', outline: 'none',
                        }}
                      />
                    </div>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button className="primary" style={{ fontSize: '0.8rem' }}
                    onClick={() => moveIdea(idea, 'next')}>Markera publicerat →</button>
                  <button style={{ fontSize: '0.8rem' }}
                    onClick={() => moveIdea(idea, 'prev')}>← Tillbaka</button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Step: Publicerat */}
      {step === 'published' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>
            Publicerat content — markera datum
          </div>
          {loading ? (
            <div style={{ color: 'var(--muted)' }}>Laddar…</div>
          ) : ideasInStep('published').length === 0 ? (
            <div style={{ color: 'var(--muted)', fontSize: '0.9rem', padding: '1rem 0' }}>
              Inget publicerat ännu.
            </div>
          ) : (
            ideasInStep('published').map(idea => (
              <div key={idea.id} style={{
                background: '#fff', border: '1px solid var(--border)',
                borderRadius: 12, padding: '1.1rem 1.25rem',
                display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem',
              }}>
                <div>
                  <div style={{ fontWeight: 600, fontSize: '0.92rem', marginBottom: 4 }}>{idea.title}</div>
                  {idea.platform && <Badge color={PLATFORM_COLOR[idea.platform] || '#9CA3AF'}>{idea.platform}</Badge>}
                </div>
                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                  <input type="date"
                    style={{
                      border: '1px solid var(--border)', borderRadius: 7,
                      padding: '5px 10px', background: 'var(--bg)', color: 'var(--text)', fontSize: '0.82rem',
                    }}
                  />
                  <button className="primary" style={{ fontSize: '0.78rem', padding: '5px 10px' }}
                    onClick={() => moveIdea(idea, 'next')}>→ Resultat</button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Step: Resultat */}
      {step === 'results' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ fontSize: '0.85rem', color: 'var(--muted)', flex: 1 }}>
              Faktiska resultat från Meta — sorterat på engagement
            </div>
            <select value={platform} onChange={e => setPlatform(e.target.value)}
              style={{ border: '1px solid var(--border)', borderRadius: 7, padding: '0.4rem 0.7rem', background: 'var(--bg)', color: 'var(--text)' }}>
              <option value="">Alla plattformar</option>
              <option value="instagram">Instagram</option>
              <option value="facebook">Facebook</option>
            </select>
            <select value={postType} onChange={e => setPostType(e.target.value)}
              style={{ border: '1px solid var(--border)', borderRadius: 7, padding: '0.4rem 0.7rem', background: 'var(--bg)', color: 'var(--text)' }}>
              <option value="">Alla format</option>
              <option value="reel">Reel</option>
              <option value="image">Bild</option>
              <option value="carousel">Carousel</option>
              <option value="video">Video</option>
            </select>
          </div>

          {postsLoading || (step === 'results' && loading) ? (
            <div style={{ color: 'var(--muted)' }}>Laddar inlägg…</div>
          ) : sortedPosts.length === 0 ? (
            <div style={{ color: 'var(--muted)', fontSize: '0.9rem', padding: '1rem 0' }}>
              Inga inlägg. Kör Meta Organic-sync för att hämta data.
            </div>
          ) : (
            <>
              {/* Learning box for top post */}
              {sortedPosts[0] && (
                <div style={{
                  background: 'rgba(74,82,31,0.07)', border: '1px solid rgba(74,82,31,0.25)',
                  borderRadius: 12, padding: '1rem 1.25rem', marginBottom: '0.25rem',
                }}>
                  <div style={{ fontSize: '0.72rem', fontWeight: 700, color: OLIVE, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 6 }}>
                    🎯 Lärdom: Bäst presterande inlägg
                  </div>
                  <div style={{ fontSize: '0.875rem', fontWeight: 600 }}>
                    {sortedPosts[0].hook || sortedPosts[0].caption?.slice(0, 80) || '(ingen hook)'}
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--muted)', marginTop: 4 }}>
                    {sortedPosts[0].post_type} · {sortedPosts[0].platform}
                    {sortedPosts[0].video_duration > 0 ? ` · ${Math.round(sortedPosts[0].video_duration)}s` : ''}
                  </div>
                </div>
              )}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {sortedPosts.map(p => <PostCard key={`${p.platform}-${p.post_id}`} post={p} />)}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
