import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Calendar, Glasses, Search, Shield, Sparkles } from 'lucide-react';
import { BookmarkItem, BrowserSettings } from '../types';

type ZoneKey = 'ET' | 'PT' | 'CT' | 'MT' | 'Any';

const ZONES: ZoneKey[] = ['ET', 'PT', 'CT', 'MT', 'Any'];

const ZONE_IDS: Record<Exclude<ZoneKey, 'Any'>, string> = {
  ET: 'America/New_York',
  PT: 'America/Los_Angeles',
  CT: 'America/Chicago',
  MT: 'America/Denver',
};

interface ZonedParts {
  year: number;
  month: number; // 1-12
  day: number;
  hour: number;
  minute: number;
  weekday: string;
}

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function getZonedParts(date: Date, timeZone?: string): ZonedParts {
  const key = timeZone || 'local';
  let fmt = formatterCache.get(key);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      hour12: false,
      weekday: 'long',
    });
    formatterCache.set(key, fmt);
  }

  const parts = fmt.formatToParts(date);
  const pick = (type: string) => parts.find((p) => p.type === type)?.value ?? '';

  const hourRaw = Number(pick('hour'));
  return {
    year: Number(pick('year')),
    month: Number(pick('month')),
    day: Number(pick('day')),
    hour: hourRaw === 24 ? 0 : hourRaw,
    minute: Number(pick('minute')),
    weekday: pick('weekday'),
  };
}

interface NewTabPageProps {
  settings: BrowserSettings;
  bookmarks: BookmarkItem[];
  isPrivate: boolean;
  onNavigate: (url: string) => void;
  onOpenAttendent: () => void;
  onOpenPrivate: () => void;
  onCloseIncognito?: () => void;
  onOpenSettings: () => void;
}

export const NewTabPage: React.FC<NewTabPageProps> = ({
  settings,
  bookmarks,
  isPrivate,
  onNavigate,
  onOpenAttendent,
  onOpenPrivate,
  onCloseIncognito,
  onOpenSettings,
}) => {
  const [query, setQuery] = useState('');
  const [now, setNow] = useState<Date>(() => new Date());
  const [timezone, setTimezone] = useState<ZoneKey>('Any');

  // The clock only displays minutes. Optimized mode drops the 1 Hz React
  // render to a 15 s tick while keeping the displayed time correct.
  const clockTickMs = settings.performanceMode ? 15_000 : 1_000;
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), clockTickMs);
    return () => clearInterval(id);
  }, [clockTickMs]);

  const zoneId = timezone === 'Any' ? undefined : ZONE_IDS[timezone];

  const zoned = useMemo(() => getZonedParts(now, zoneId), [now, zoneId]);

  const timeStr = `${String(zoned.hour).padStart(2, '0')}:${String(zoned.minute).padStart(2, '0')}`;

  const monthLabel = useMemo(
    () => new Date(zoned.year, zoned.month - 1, 1).toLocaleDateString(undefined, { month: 'long' }),
    [zoned.year, zoned.month]
  );

  const calendarCells = useMemo(() => {
    const firstWeekday = new Date(zoned.year, zoned.month - 1, 1).getDay();
    const daysInMonth = new Date(zoned.year, zoned.month, 0).getDate();
    const cells: Array<number | null> = [];
    for (let i = 0; i < firstWeekday; i += 1) cells.push(null);
    for (let d = 1; d <= daysInMonth; d += 1) cells.push(d);
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, [zoned.year, zoned.month]);

  const quickLinks = bookmarks.slice(0, 6);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    onNavigate(query.trim());
    setQuery('');
  };

  return (
    <div
      style={{
        flex: 1,
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '56px 40px 40px',
        position: 'relative',
        overflowY: 'auto',
        gap: 28,
      }}
    >
      {/* Top status / timezone selector */}
      <div
        className="no-drag"
        style={{
          position: 'absolute',
          top: 18,
          right: 24,
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          zIndex: 2,
        }}
      >
        <button className="pill-btn" onClick={onOpenPrivate} title="Open Incognito (Ctrl+Shift+N)">
          <Glasses size={12} /> Incognito
        </button>
        {isPrivate && onCloseIncognito && (
          <button className="pill-btn" onClick={onCloseIncognito} title="Close all incognito tabs">
            <Glasses size={12} /> Exit
          </button>
        )}
        <button className="pill-btn" onClick={onOpenSettings}>
          <Shield size={12} /> {settings.transparencyEnabled ? 'Glass Mode' : 'Opaque Mode'}
        </button>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 2,
            padding: 3,
            borderRadius: 999,
            border: '1px solid var(--border-hairline)',
            background: 'var(--bg-surface)',
          }}
        >
          {ZONES.map((z) => (
            <button
              key={z}
              className={`pill-btn ${timezone === z ? 'active' : ''}`}
              onClick={() => setTimezone(z)}
              style={{
                padding: '4px 9px',
                fontSize: 11,
                border: '1px solid transparent',
                background: timezone === z ? 'var(--bg-elevated)' : 'transparent',
                color: timezone === z ? 'var(--text-primary)' : 'var(--text-secondary)',
              }}
            >
              {z}
            </button>
          ))}
        </div>
      </div>

      {/* Clock & wordmark */}
      <div style={{ textAlign: 'center' }}>
        <div
          style={{
            fontSize: 62,
            fontWeight: 300,
            letterSpacing: '-0.045em',
            color: 'var(--text-primary)',
            lineHeight: 1.02,
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {timeStr}
        </div>
        <div
          style={{
            marginTop: 10,
            fontSize: 11.5,
            fontWeight: 500,
            letterSpacing: '0.26em',
            color: 'var(--text-muted)',
            textTransform: 'uppercase',
          }}
        >
          {isPrivate ? 'AETHER // INCOGNITO' : 'AETHER // CHROMIUM'}
        </div>
      </div>

      {/* Search */}
      <form
        onSubmit={handleSubmit}
        className="no-drag"
        style={{
          width: '100%',
          maxWidth: 620,
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          padding: '12px 16px',
          borderRadius: 999,
          border: '1px solid var(--border-hairline)',
          background: 'var(--bg-surface)',
          backdropFilter: 'blur(18px)',
        }}
      >
        <Search size={16} color="var(--text-muted)" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={settings.searchEngine === 'aether' ? 'Search with Aether Search' : 'Search or enter address'}
          spellCheck={false}
          style={{
            flex: 1,
            border: 'none',
            outline: 'none',
            background: 'transparent',
            color: 'var(--text-primary)',
            fontSize: 14,
            letterSpacing: '0.01em',
          }}
        />
        <button
          type="submit"
          className="icon-btn"
          aria-label="Navigate"
          style={{ width: 28, height: 28 }}
        >
          <ArrowRight size={15} />
        </button>
      </form>

      {/* Calendar widget */}
      <div
        className="no-drag"
        style={{
          width: '100%',
          maxWidth: 340,
          padding: 18,
          borderRadius: 16,
          border: '1px solid var(--border-hairline)',
          background: 'var(--bg-surface)',
          backdropFilter: 'blur(18px)',
          boxShadow: 'var(--shadow-glass)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Calendar size={14} color="var(--text-muted)" />
            <span style={{ fontSize: 13, fontWeight: 500, letterSpacing: '0.02em', color: 'var(--text-primary)' }}>
              {monthLabel} {zoned.year}
            </span>
          </div>
          <span
            style={{
              fontSize: 10.5,
              letterSpacing: '0.18em',
              textTransform: 'uppercase',
              color: 'var(--text-muted)',
            }}
          >
            {timezone === 'Any' ? 'Local' : timezone}
          </span>
        </div>

        <div style={{ fontSize: 30, fontWeight: 300, lineHeight: 1.1, color: 'var(--text-primary)' }}>
          {zoned.weekday}
        </div>
        <div style={{ marginTop: 2, marginBottom: 16, fontSize: 12.5, color: 'var(--text-secondary)' }}>
          {monthLabel} {zoned.day}, {zoned.year}
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(7, 1fr)',
            gap: 2,
            fontSize: 10.5,
            color: 'var(--text-muted)',
            textAlign: 'center',
          }}
        >
          {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
            <div key={`h-${i}`} style={{ padding: '4px 0', letterSpacing: '0.1em' }}>
              {d}
            </div>
          ))}
          {calendarCells.map((day, i) => {
            const isToday = day === zoned.day;
            return (
              <div
                key={`c-${i}`}
                style={{
                  padding: '5px 0',
                  borderRadius: 7,
                  fontSize: 11.5,
                  fontVariantNumeric: 'tabular-nums',
                  color: day ? (isToday ? 'var(--bg-canvas)' : 'var(--text-secondary)') : 'transparent',
                  background: isToday ? 'var(--accent-warm)' : 'transparent',
                  border: day && !isToday ? '1px solid var(--border-hairline)' : '1px solid transparent',
                }}
              >
                {day ?? '·'}
              </div>
            );
          })}
        </div>
      </div>

      {/* Quick links */}
      {quickLinks.length > 0 && (
        <div
          className="no-drag"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'center',
            gap: 8,
            maxWidth: 620,
          }}
        >
          {quickLinks.map((b) => (
            <button
              key={b.id}
              className="pill-btn"
              onClick={() => onNavigate(b.url)}
              title={b.url}
              style={{ maxWidth: 190 }}
            >
              <span
                style={{
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                  fontSize: 11.5,
                }}
              >
                {b.title || b.url}
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Attendent entry */}
      <button className="pill-btn no-drag" onClick={onOpenAttendent} style={{ marginTop: 2 }}>
        <Sparkles size={12} /> Ask Attendent
      </button>
    </div>
  );
};
