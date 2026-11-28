import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, ExternalLink, Globe, Search, Settings2, Sparkles } from 'lucide-react';

interface SearchPageProps {
  url: string;
  onNavigate: (url: string) => void;
  onOpenSettings: () => void;
}

interface SearchResult {
  title: string;
  link: string;
  snippet: string;
  displayLink: string;
}

interface SearchOutcome {
  query: string;
  results: SearchResult[];
  answer: string;
  error?: string;
  answerError?: string;
  searchConnected: boolean;
  aiConnected: boolean;
}

function openExternal(url: string) {
  if (url && window.aether?.tabs?.create) window.aether.tabs.create({ url });
}

function displayHost(link: string): string {
  try {
    return new URL(link).hostname;
  } catch {
    return link;
  }
}

export const SearchPage: React.FC<SearchPageProps> = ({ url, onNavigate, onOpenSettings }) => {
  const query = useMemo(() => {
    const raw = url.split('?')[1] || '';
    return new URLSearchParams(raw).get('q') || '';
  }, [url]);

  const [input, setInput] = useState(query);
  const [outcome, setOutcome] = useState<SearchOutcome | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => setInput(query), [query]);

  useEffect(() => {
    let cancelled = false;
    if (!query.trim()) {
      setOutcome(null);
      setLoading(false);
      return () => {
        cancelled = true;
      };
    }

    setLoading(true);
    window.aether?.search
      ?.run(query)
      .then((res: SearchOutcome) => {
        if (!cancelled) setOutcome(res);
      })
      .catch((err: any) => {
        if (!cancelled) {
          setOutcome({
            query,
            results: [],
            answer: '',
            error: err?.message || 'Search failed',
            searchConnected: false,
            aiConnected: false,
          });
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [query]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = input.trim();
    if (!q) return;
    onNavigate(`aether://search?q=${encodeURIComponent(q)}`);
  };

  const renderAnswer = (text: string) =>
    text.split('\n').map((line, i) => {
      const parts = line.split(/(\[\d+\])/g);
      return (
        <div key={`line-${i}`} style={{ minHeight: line ? undefined : 8 }}>
          {parts.map((part, j) => {
            const match = /^\[(\d+)\]$/.exec(part);
            const index = match ? Number(match[1]) - 1 : -1;
            const target = index >= 0 ? outcome?.results[index]?.link : undefined;
            if (!target) return <React.Fragment key={j}>{part}</React.Fragment>;
            return (
              <a
                key={j}
                href={target}
                onClick={(e) => {
                  e.preventDefault();
                  openExternal(target);
                }}
                style={{ color: 'var(--text-primary)', textDecoration: 'underline dotted', cursor: 'pointer' }}
              >
                {part}
              </a>
            );
          })}
        </div>
      );
    });

  return (
    <div
      className="animate-panel no-drag"
      style={{
        flex: 1,
        height: '100%',
        overflowY: 'auto',
        background: 'var(--bg-canvas)',
        padding: '26px 40px 56px',
      }}
    >
      <div style={{ maxWidth: 820, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <div style={{ fontSize: 11, letterSpacing: '0.22em', color: 'var(--text-muted)' }}>AETHER // WEB</div>
            <h1 style={{ fontSize: 26, fontWeight: 500, letterSpacing: '-0.03em', marginTop: 4 }}>Aether Search</h1>
          </div>
          <button className="pill-btn" onClick={onOpenSettings}>
            <Settings2 size={12} /> Search settings
          </button>
        </div>

        <form
          onSubmit={submit}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '10px 14px',
            borderRadius: 999,
            border: '1px solid var(--border-strong)',
            background: 'var(--bg-surface)',
          }}
        >
          <Search size={16} color="var(--text-muted)" />
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Search the web with Aether"
            style={{
              flex: 1,
              border: 'none',
              outline: 'none',
              background: 'transparent',
              color: 'var(--text-primary)',
              fontSize: 14,
            }}
          />
          <button type="submit" className="icon-btn" aria-label="Search" disabled={loading}>
            <ArrowRight size={15} />
          </button>
        </form>

        {outcome && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <span style={chipStyle}>
              <Globe size={11} /> Google results {outcome.searchConnected ? 'connected' : 'not connected'}
            </span>
            <span style={chipStyle}>
              <Sparkles size={11} /> Attendent {outcome.aiConnected ? 'connected' : 'not connected'}
            </span>
            <span style={chipStyle}>{outcome.results.length} sources</span>
          </div>
        )}

        {loading && (
          <div style={{ fontSize: 13, color: 'var(--text-muted)', padding: '18px 0' }}>
            Searching the web{outcome?.aiConnected ? ' and asking Attendent' : ''}…
          </div>
        )}

        {!loading && outcome?.error && (
          <div
            style={{
              padding: 16,
              borderRadius: 14,
              border: '1px solid var(--border-hairline)',
              background: 'var(--bg-surface)',
              color: 'var(--text-secondary)',
              fontSize: 13,
              lineHeight: 1.6,
            }}
          >
            {outcome.error}
            <div style={{ marginTop: 10 }}>
              <button className="pill-btn" onClick={onOpenSettings}>
                <Settings2 size={12} /> Open settings
              </button>
            </div>
          </div>
        )}

        {!loading && outcome?.answer && (
          <section
            style={{
              padding: 20,
              borderRadius: 16,
              border: '1px solid var(--border-strong)',
              background: 'var(--bg-elevated)',
              boxShadow: 'var(--shadow-glass)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <Sparkles size={14} />
              <span style={{ fontSize: 12, fontWeight: 600, letterSpacing: '0.12em' }}>AETHER ANSWER</span>
            </div>
            <div style={{ fontSize: 14, lineHeight: 1.75, color: 'var(--text-primary)', whiteSpace: 'pre-wrap' }}>
              {renderAnswer(outcome.answer)}
            </div>
            {outcome.answerError && (
              <div style={{ marginTop: 10, fontSize: 11.5, color: 'var(--text-muted)' }}>{outcome.answerError}</div>
            )}
            {outcome.results.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 16 }}>
                {outcome.results.slice(0, 6).map((r, i) => (
                  <button
                    key={`${r.link}-${i}`}
                    className="pill-btn"
                    onClick={() => openExternal(r.link)}
                    style={{ fontSize: 10.5, padding: '4px 9px' }}
                    title={r.link}
                  >
                    [{i + 1}] {r.displayLink || displayHost(r.link)}
                  </button>
                ))}
              </div>
            )}
          </section>
        )}

        {!loading && outcome && outcome.results.length > 0 && (
          <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ fontSize: 11, letterSpacing: '0.16em', color: 'var(--text-muted)' }}>WEB RESULTS</div>
            {outcome.results.map((r, i) => (
              <article
                key={`${r.link}-${i}`}
                style={{
                  padding: '14px 16px',
                  borderRadius: 12,
                  border: '1px solid var(--border-hairline)',
                  background: 'var(--bg-surface)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                  <span
                    style={{
                      flexShrink: 0,
                      width: 20,
                      height: 20,
                      borderRadius: 6,
                      border: '1px solid var(--border-hairline)',
                      display: 'grid',
                      placeItems: 'center',
                      fontSize: 10,
                      color: 'var(--text-muted)',
                    }}
                  >
                    {i + 1}
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <button
                      onClick={() => openExternal(r.link)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        background: 'transparent',
                        border: 'none',
                        padding: 0,
                        color: 'var(--text-primary)',
                        fontSize: 13.5,
                        fontWeight: 500,
                        cursor: 'pointer',
                        textAlign: 'left',
                      }}
                    >
                      <span>{r.title}</span>
                      <ExternalLink size={11} color="var(--text-muted)" />
                    </button>
                    <div style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 3 }}>
                      {r.displayLink || r.link}
                    </div>
                    <div style={{ fontSize: 12.5, lineHeight: 1.55, color: 'var(--text-secondary)', marginTop: 7 }}>
                      {r.snippet}
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </section>
        )}

        {!loading && outcome?.searchConnected && !outcome.aiConnected && (
          <div
            style={{
              padding: 14,
              borderRadius: 12,
              border: '1px solid var(--border-hairline)',
              background: 'var(--bg-surface)',
              fontSize: 12.5,
              color: 'var(--text-secondary)',
              lineHeight: 1.6,
            }}
          >
            Connect the Attendent API key to get an instant answer synthesized from these results.
          </div>
        )}
      </div>
    </div>
  );
};

const chipStyle: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  padding: '5px 10px',
  borderRadius: 999,
  border: '1px solid var(--border-hairline)',
  background: 'var(--bg-surface)',
  color: 'var(--text-secondary)',
  fontSize: 10.5,
};
