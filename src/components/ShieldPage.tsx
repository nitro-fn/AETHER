import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Ban,
  Bug,
  Cookie,
  Database,
  EyeOff,
  Fingerprint,
  Globe,
  Plus,
  RefreshCw,
  Shield,
  ShieldCheck,
  ShieldOff,
  Trash2,
  Zap,
} from 'lucide-react';
import { AdBlockCategory, AdBlockLevel, AdBlockSnapshot } from '../types';

interface ShieldPageProps {
  currentUrl: string;
  onNavigate: (url: string) => void;
}

const LEVELS: Array<{ id: AdBlockLevel; name: string; desc: string }> = [
  { id: 'balanced', name: 'Balanced', desc: 'Curated ad and tracker domains. Pages load intact.' },
  { id: 'strict', name: 'Strict', desc: 'Adds path heuristics and generic ad slots.' },
  { id: 'aggressive', name: 'Aggressive', desc: 'Also hides consent walls, promos and social rails.' },
];

const CATEGORY_META: Array<{
  id: AdBlockCategory;
  name: string;
  desc: string;
  icon: React.ReactNode;
}> = [
  { id: 'ads', name: 'Advertising', desc: 'Display, native and video inventory networks.', icon: <Ban size={15} /> },
  { id: 'trackers', name: 'Trackers & analytics', desc: 'Pixels, session recorders, attribution SDKs.', icon: <Fingerprint size={15} /> },
  { id: 'annoyances', name: 'Annoyances', desc: 'Consent walls, newsletter modals, social rails.', icon: <Cookie size={15} /> },
  { id: 'malware', name: 'Malware & miners', desc: 'Crypto-mining scripts and malvertising hosts.', icon: <Bug size={15} /> },
  { id: 'telemetry', name: 'Vendor telemetry', desc: 'Operating-system and application telemetry.', icon: <Database size={15} /> },
];

const EMPTY_SNAPSHOT: AdBlockSnapshot = {
  enabled: true,
  level: 'balanced',
  categories: { ads: true, trackers: true, annoyances: true, malware: true, telemetry: true },
  allowlist: [],
  stats: {
    totalBlocked: 0,
    dataSavedBytes: 0,
    byCategory: { ads: 0, trackers: 0, annoyances: 0, malware: 0, telemetry: 0 },
    byHost: {},
    sessionBlocked: 0,
  },
  recent: [],
  ruleCounts: { ads: 0, trackers: 0, annoyances: 0, malware: 0, telemetry: 0 },
  version: '1.0.0',
  engine: 'Aegis Shield',
};

function formatBytes(bytes: number): string {
  if (!bytes || bytes < 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value >= 100 ? Math.round(value) : value.toFixed(1)} ${units[unit]}`;
}

function formatCount(value: number): string {
  return Math.round(value || 0).toLocaleString();
}

function timeAgo(ts: number): string {
  const diff = Math.max(0, Date.now() - ts);
  if (diff < 5_000) return 'just now';
  if (diff < 60_000) return `${Math.floor(diff / 1000)}s ago`;
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  return `${Math.floor(diff / 3_600_000)}h ago`;
}

function hostFromUrl(url: string): string {
  if (!/^https?:\/\//i.test(url)) return '';
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

const Toggle: React.FC<{ on: boolean; onChange: (next: boolean) => void; label?: string }> = ({
  on,
  onChange,
  label,
}) => (
  <button
    type="button"
    aria-label={label || (on ? 'Disable' : 'Enable')}
    aria-pressed={on}
    className="premium-switch"
    data-on={on ? 'true' : 'false'}
    onClick={() => onChange(!on)}
  />
);

const Stat: React.FC<{ label: string; value: string; hint?: string; accent?: boolean }> = ({
  label,
  value,
  hint,
  accent,
}) => (
  <div
    style={{
      padding: '14px 16px',
      borderRadius: 14,
      border: '1px solid var(--border-hairline)',
      background: accent ? 'var(--bg-tab-active)' : 'var(--bg-surface)',
      minWidth: 0,
    }}
  >
    <div
      style={{
        fontSize: 10,
        letterSpacing: '0.2em',
        textTransform: 'uppercase',
        color: 'var(--text-muted)',
        marginBottom: 8,
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
      }}
    >
      {label}
    </div>
    <div
      style={{
        fontFamily: 'JetBrains Mono, monospace',
        fontSize: 22,
        fontWeight: 400,
        letterSpacing: '-0.02em',
        color: 'var(--text-primary)',
        fontVariantNumeric: 'tabular-nums',
      }}
    >
      {value}
    </div>
    {hint && <div style={{ marginTop: 6, fontSize: 10.5, color: 'var(--text-muted)' }}>{hint}</div>}
  </div>
);

const ShieldRing: React.FC<{ score: number; blocked: number; enabled: boolean }> = ({
  score,
  blocked,
  enabled,
}) => {
  const radius = 78;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - Math.max(0, Math.min(100, score)) / 100);

  return (
    <div style={{ position: 'relative', width: 196, height: 196, display: 'grid', placeItems: 'center' }}>
      <div
        style={{
          position: 'absolute',
          inset: 14,
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(232,231,226,0.12), transparent 68%)',
          animation: 'shieldPulse 4.5s ease-in-out infinite',
        }}
      />
      <svg width={196} height={196} style={{ transform: 'rotate(-90deg)' }}>
        <defs>
          <linearGradient id="aegisArc" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#E8E7E2" />
            <stop offset="100%" stopColor="#D6CFC1" />
          </linearGradient>
        </defs>
        <circle cx={98} cy={98} r={radius} fill="none" stroke="var(--border-hairline)" strokeWidth={6} />
        <circle
          cx={98}
          cy={98}
          r={radius}
          fill="none"
          stroke="url(#aegisArc)"
          strokeWidth={6}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{
            transition: 'stroke-dashoffset 700ms cubic-bezier(0.22, 1, 0.36, 1)',
            opacity: enabled ? 1 : 0.22,
          }}
        />
      </svg>
      <div style={{ position: 'absolute', textAlign: 'center' }}>
        <div
          style={{
            fontFamily: 'JetBrains Mono, monospace',
            fontSize: 32,
            fontWeight: 400,
            letterSpacing: '-0.03em',
            color: 'var(--text-primary)',
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {formatCount(blocked)}
        </div>
        <div
          style={{
            marginTop: 5,
            fontSize: 9.5,
            letterSpacing: '0.22em',
            textTransform: 'uppercase',
            color: 'var(--text-muted)',
          }}
        >
          Blocked now
        </div>
      </div>
    </div>
  );
};

const Card: React.FC<{
  eyebrow: string;
  title: string;
  right?: React.ReactNode;
  children: React.ReactNode;
  padding?: number;
}> = ({ eyebrow, title, right, children, padding = 20 }) => (
  <div className="premium-card" style={{ padding }}>
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 16 }}>
      <div>
        <div
          style={{
            fontSize: 9.5,
            letterSpacing: '0.24em',
            textTransform: 'uppercase',
            color: 'var(--text-muted)',
          }}
        >
          {eyebrow}
        </div>
        <div style={{ marginTop: 6, fontSize: 15, fontWeight: 500, letterSpacing: '-0.01em', color: 'var(--text-primary)' }}>
          {title}
        </div>
      </div>
      {right}
    </div>
    {children}
  </div>
);

export const ShieldPage: React.FC<ShieldPageProps> = ({ currentUrl, onNavigate }) => {
  const [snapshot, setSnapshot] = useState<AdBlockSnapshot | null>(null);
  const [siteInput, setSiteInput] = useState('');
  const [, setTick] = useState(0);

  const api = (window as any).aether?.adblock;

  useEffect(() => {
    let alive = true;
    const unsub = api?.onUpdate?.((next: AdBlockSnapshot) => {
      if (alive) setSnapshot(next);
    });
    api?.getState?.().then((next: AdBlockSnapshot) => {
      if (alive) setSnapshot(next);
    });
    const timer = setInterval(() => setTick((v) => v + 1), 10_000);
    return () => {
      alive = false;
      unsub?.();
      clearInterval(timer);
    };
  }, []);

  const snap = snapshot ?? EMPTY_SNAPSHOT;

  const apply = (promise: Promise<AdBlockSnapshot> | undefined) => {
    promise?.then(setSnapshot).catch(() => {});
  };

  const host = hostFromUrl(currentUrl);
  const paused = Boolean(host) && snap.allowlist.some((entry) => host === entry || host.endsWith(`.${entry}`));

  const levelIndex = Math.max(0, LEVELS.findIndex((l) => l.id === snap.level));
  const activeCategories = Object.values(snap.categories).filter(Boolean).length;
  const totalRules = useMemo(
    () =>
      snap.ruleCounts.ads +
      snap.ruleCounts.trackers +
      snap.ruleCounts.annoyances +
      snap.ruleCounts.malware +
      snap.ruleCounts.telemetry,
    [snap.ruleCounts]
  );
  const score = snap.enabled ? Math.min(99, 44 + (levelIndex + 1) * 10 + activeCategories * 5) : 0;

  const addSite = () => {
    const value = siteInput.trim();
    if (!value) return;
    apply(api?.addSite?.(value));
    setSiteInput('');
  };

  return (
    <div
      style={{
        flex: 1,
        height: '100%',
        overflowY: 'auto',
        padding: '30px 34px 44px',
        display: 'flex',
        justifyContent: 'center',
      }}
    >
      <div style={{ width: '100%', maxWidth: 1080, display: 'flex', flexDirection: 'column', gap: 18 }}>
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            gap: 20,
            flexWrap: 'wrap',
          }}
        >
          <div>
            <div
              style={{
                fontSize: 9.5,
                letterSpacing: '0.3em',
                textTransform: 'uppercase',
                color: 'var(--text-muted)',
              }}
            >
              Aegis Shield // Built-in Extension
            </div>
            <h1
              style={{
                marginTop: 10,
                fontSize: 34,
                fontWeight: 300,
                letterSpacing: '-0.035em',
                lineHeight: 1.05,
                color: 'var(--text-primary)',
              }}
            >
              Silent protection.
            </h1>
            <p
              style={{
                marginTop: 10,
                maxWidth: 560,
                fontSize: 12.5,
                lineHeight: 1.65,
                color: 'var(--text-secondary)',
              }}
            >
              Requests are cancelled inside Chromium before they leave the machine, then surviving ad containers are hidden at
              paint time. No remote list fetch, no telemetry, no store install.
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                padding: '7px 13px',
                borderRadius: 999,
                border: '1px solid var(--border-hairline)',
                background: 'var(--bg-surface)',
                fontSize: 10.5,
                letterSpacing: '0.18em',
                textTransform: 'uppercase',
                color: snap.enabled ? 'var(--text-primary)' : 'var(--text-muted)',
              }}
            >
              <span
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: '50%',
                  background: snap.enabled ? 'var(--accent-warm)' : 'var(--text-muted)',
                  boxShadow: snap.enabled ? '0 0 10px rgba(214,207,193,0.8)' : 'none',
                }}
              />
              {snap.enabled ? 'Active' : 'Paused'}
            </div>
            <Toggle
              on={snap.enabled}
              onChange={(next) => apply(api?.setEnabled?.(next))}
              label="Toggle Aegis Shield"
            />
          </div>
        </div>

        {/* Hero */}
        <div
          className="premium-card premium-rise"
          style={{
            padding: 26,
            display: 'grid',
            gridTemplateColumns: 'auto minmax(0, 1fr)',
            gap: 28,
            alignItems: 'center',
          }}
        >
          <ShieldRing score={score} blocked={snap.stats.sessionBlocked} enabled={snap.enabled} />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
            <Stat label="Blocked this session" value={formatCount(snap.stats.sessionBlocked)} accent />
            <Stat label="All-time blocked" value={formatCount(snap.stats.totalBlocked)} />
            <Stat label="Data saved" value={formatBytes(snap.stats.dataSavedBytes)} hint="Estimated from resource type" />
            <Stat label="Active rules" value={formatCount(totalRules)} hint={`${snap.engine} ${snap.version}`} />
          </div>
        </div>

        {/* Strength + current site */}
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.35fr) minmax(0, 1fr)', gap: 18 }}>
          <Card eyebrow="Engine mode" title="Protection strength">
            <div className="premium-seg">
              {LEVELS.map((level) => (
                <button
                  key={level.id}
                  data-active={snap.level === level.id ? 'true' : 'false'}
                  onClick={() => apply(api?.setLevel?.(level.id))}
                >
                  {level.name}
                </button>
              ))}
            </div>
            <div
              style={{
                marginTop: 14,
                display: 'flex',
                alignItems: 'flex-start',
                gap: 10,
                fontSize: 11.5,
                lineHeight: 1.6,
                color: 'var(--text-secondary)',
              }}
            >
              <Zap size={13} style={{ marginTop: 2, flexShrink: 0, color: 'var(--text-muted)' }} />
              <span>{LEVELS[levelIndex].desc}</span>
            </div>
          </Card>

          <Card
            eyebrow="Per-site control"
            title={host || 'No site open'}
            right={
              host ? (
                <span
                  style={{
                    fontSize: 9.5,
                    letterSpacing: '0.16em',
                    textTransform: 'uppercase',
                    padding: '4px 9px',
                    borderRadius: 999,
                    border: '1px solid var(--border-hairline)',
                    color: paused ? 'var(--text-muted)' : 'var(--text-secondary)',
                  }}
                >
                  {paused ? 'Exempt' : 'Filtered'}
                </span>
              ) : null
            }
          >
            {host ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--text-secondary)' }}>
                  <Globe size={13} style={{ color: 'var(--text-muted)' }} />
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{host}</span>
                </div>
                <button
                  className="pill-btn"
                  style={{ justifyContent: 'center' }}
                  onClick={() => apply(api?.toggleSite?.(host))}
                >
                  {paused ? <ShieldCheck size={13} /> : <ShieldOff size={13} />}
                  {paused ? 'Resume protection here' : 'Pause on this site'}
                </button>
                <div style={{ fontSize: 10.5, color: 'var(--text-muted)', lineHeight: 1.5 }}>
                  Reload the tab after changing this so the page is filtered from the first request.
                </div>
              </div>
            ) : (
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)', lineHeight: 1.6 }}>
                Open a website tab to pause or resume filtering for that domain.
              </div>
            )}
          </Card>
        </div>

        {/* Categories */}
        <Card
          eyebrow="Filter classes"
          title="What gets neutralised"
          right={
            <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
              {activeCategories}/{CATEGORY_META.length} active
            </span>
          }
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {CATEGORY_META.map((category) => (
              <div key={category.id} className="premium-row">
                <div
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: 9,
                    display: 'grid',
                    placeItems: 'center',
                    border: '1px solid var(--border-hairline)',
                    background: 'var(--bg-surface)',
                    color: 'var(--text-secondary)',
                    flexShrink: 0,
                  }}
                >
                  {category.icon}
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: 12.5, fontWeight: 500, color: 'var(--text-primary)' }}>{category.name}</div>
                  <div
                    style={{
                      fontSize: 10.5,
                      color: 'var(--text-muted)',
                      marginTop: 2,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {category.desc}
                  </div>
                </div>
                <div
                  style={{
                    fontFamily: 'JetBrains Mono, monospace',
                    fontSize: 10.5,
                    color: 'var(--text-muted)',
                    padding: '3px 8px',
                    borderRadius: 999,
                    border: '1px solid var(--border-hairline)',
                    flexShrink: 0,
                  }}
                >
                  {snap.ruleCounts[category.id]}
                </div>
                <Toggle
                  on={Boolean(snap.categories[category.id])}
                  onChange={(next) => apply(api?.setCategory?.(category.id, next))}
                  label={category.name}
                />
              </div>
            ))}
          </div>
        </Card>

        {/* Activity + exemptions */}
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.5fr) minmax(0, 1fr)', gap: 18 }}>
          <Card
            eyebrow="Live feed"
            title="Recent interceptions"
            right={
              <button
                className="icon-btn"
                title="Reset counters"
                onClick={() => apply(api?.clearStats?.())}
                style={{ width: 26, height: 26 }}
              >
                <RefreshCw size={13} />
              </button>
            }
          >
            {snap.recent.length === 0 ? (
              <div
                style={{
                  border: '1px dashed var(--border-hairline)',
                  borderRadius: 14,
                  padding: '30px 20px',
                  textAlign: 'center',
                  color: 'var(--text-muted)',
                }}
              >
                <Shield size={20} style={{ opacity: 0.5 }} />
                <div style={{ marginTop: 10, fontSize: 12 }}>Nothing blocked yet.</div>
                <div style={{ marginTop: 4, fontSize: 10.5 }}>
                  Browse a news or shopping site — the feed fills in real time.
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 1, maxHeight: 300, overflowY: 'auto' }}>
                {snap.recent.slice(0, 14).map((event) => (
                  <div
                    key={event.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      padding: '8px 6px',
                      borderBottom: '1px solid var(--border-hairline)',
                    }}
                  >
                    <div
                      style={{
                        width: 26,
                        height: 26,
                        borderRadius: 8,
                        display: 'grid',
                        placeItems: 'center',
                        background: 'var(--bg-surface)',
                        border: '1px solid var(--border-hairline)',
                        fontFamily: 'JetBrains Mono, monospace',
                        fontSize: 10.5,
                        color: 'var(--text-secondary)',
                        flexShrink: 0,
                      }}
                    >
                      {(event.targetHost || '?').slice(0, 1).toUpperCase()}
                    </div>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div
                        style={{
                          fontSize: 11.5,
                          color: 'var(--text-primary)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {event.targetHost || event.url}
                      </div>
                      <div
                        style={{
                          fontSize: 9.5,
                          color: 'var(--text-muted)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                          fontFamily: 'JetBrains Mono, monospace',
                        }}
                      >
                        {event.resourceType} · {event.rule}
                      </div>
                    </div>
                    <span
                      style={{
                        fontSize: 9,
                        letterSpacing: '0.14em',
                        textTransform: 'uppercase',
                        color: 'var(--text-muted)',
                        flexShrink: 0,
                      }}
                    >
                      {event.category}
                    </span>
                    <span style={{ fontSize: 9.5, color: 'var(--text-muted)', width: 54, textAlign: 'right', flexShrink: 0 }}>
                      {timeAgo(event.ts)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card eyebrow="Exemptions" title={`Allowlist · ${snap.allowlist.length}`}>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                value={siteInput}
                onChange={(e) => setSiteInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') addSite();
                }}
                placeholder="example.com"
                style={{
                  flex: 1,
                  minWidth: 0,
                  height: 30,
                  padding: '0 10px',
                  borderRadius: 9,
                  border: '1px solid var(--border-hairline)',
                  background: 'var(--bg-surface)',
                  color: 'var(--text-primary)',
                  fontSize: 11.5,
                  outline: 'none',
                }}
              />
              <button className="icon-btn" onClick={addSite} title="Add site" style={{ width: 30, height: 30 }}>
                <Plus size={14} />
              </button>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 14, maxHeight: 190, overflowY: 'auto' }}>
              {snap.allowlist.length === 0 && (
                <div style={{ fontSize: 10.5, color: 'var(--text-muted)', lineHeight: 1.6 }}>
                  No exemptions. Every site is filtered.
                </div>
              )}
              {snap.allowlist.map((entry) => (
                <span
                  key={entry}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '4px 6px 4px 10px',
                    borderRadius: 999,
                    border: '1px solid var(--border-hairline)',
                    background: 'var(--bg-surface)',
                    fontSize: 10.5,
                    color: 'var(--text-secondary)',
                  }}
                >
                  {entry}
                  <button
                    onClick={() => apply(api?.removeSite?.(entry))}
                    title={`Remove ${entry}`}
                    style={{
                      border: 'none',
                      background: 'transparent',
                      color: 'var(--text-muted)',
                      cursor: 'pointer',
                      display: 'flex',
                      padding: 0,
                    }}
                  >
                    <Trash2 size={11} />
                  </button>
                </span>
              ))}
            </div>

            <div
              style={{
                marginTop: 16,
                paddingTop: 14,
                borderTop: '1px solid var(--border-hairline)',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                fontSize: 10.5,
                color: 'var(--text-muted)',
                lineHeight: 1.5,
              }}
            >
              <EyeOff size={12} style={{ flexShrink: 0 }} />
              <span>Exempted sites bypass both network and cosmetic filtering.</span>
            </div>
          </Card>
        </div>

        {/* Footer */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
            flexWrap: 'wrap',
            padding: '2px 4px 0',
            fontSize: 10.5,
            color: 'var(--text-muted)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Activity size={12} /> {formatCount(totalRules)} rules loaded
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Shield size={12} /> {snap.engine} {snap.version}
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button className="pill-btn" onClick={() => onNavigate('aether://extensions')}>
              Manage extensions
            </button>
            <button className="pill-btn" onClick={() => apply(api?.clearStats?.())}>
              Reset statistics
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
