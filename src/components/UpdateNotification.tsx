import React from 'react';
import { Download, RefreshCw, X } from 'lucide-react';

interface UpdateNotificationProps {
  version: string;
  notes?: string;
  progress: number;
  busy: boolean;
  error?: string | null;
  onIgnore: () => void;
  onUpdate: () => void;
}

export const UpdateNotification: React.FC<UpdateNotificationProps> = ({
  version,
  notes,
  progress,
  busy,
  error,
  onIgnore,
  onUpdate,
}) => {
  const percent = Math.max(0, Math.min(100, Math.round(progress || 0)));

  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 3000,
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'flex-end',
        padding: '54px 18px 0',
        pointerEvents: 'none',
      }}
    >
      <div
        className="update-notification"
        style={{
          pointerEvents: 'auto',
          width: 372,
          maxWidth: 'calc(100vw - 36px)',
          borderRadius: 16,
          border: '1px solid var(--border-strong)',
          background: 'var(--bg-chrome)',
          boxShadow: '0 24px 70px rgba(0, 0, 0, 0.55)',
          backdropFilter: 'blur(28px) saturate(130%)',
          padding: 18,
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
          <span
            style={{
              width: 26,
              height: 26,
              borderRadius: 8,
              display: 'grid',
              placeItems: 'center',
              background: 'var(--bg-tab-active)',
              color: 'var(--text-primary)',
            }}
          >
            <RefreshCw size={14} />
          </span>
          <span style={{ fontSize: 10, letterSpacing: '0.2em', color: 'var(--text-secondary)' }}>
            UPDATE AVAILABLE
          </span>
          <button
            type="button"
            aria-label="Ignore update"
            onClick={onIgnore}
            disabled={busy}
            style={{
              marginLeft: 'auto',
              width: 24,
              height: 24,
              borderRadius: 7,
              border: '1px solid transparent',
              background: 'transparent',
              color: 'var(--text-muted)',
              cursor: busy ? 'default' : 'pointer',
              display: 'grid',
              placeItems: 'center',
            }}
          >
            <X size={13} />
          </button>
        </div>

        <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-primary)' }}>
          update the app
        </div>
        <div style={{ fontSize: 12, lineHeight: 1.6, color: 'var(--text-secondary)' }}>
          AETHER {version} is ready. Download the SHA-256 verified installer from GitHub and restart to finish updating.
        </div>

        {notes && (
          <div
            style={{
              fontSize: 11,
              lineHeight: 1.6,
              color: 'var(--text-muted)',
              whiteSpace: 'pre-wrap',
              maxHeight: 74,
              overflow: 'hidden',
              borderLeft: '2px solid var(--border-strong)',
              paddingLeft: 10,
            }}
          >
            {String(notes).slice(0, 260)}
          </div>
        )}

        {busy && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div
              style={{
                height: 4,
                borderRadius: 99,
                overflow: 'hidden',
                background: 'var(--bg-chrome)',
                border: '1px solid var(--border-hairline)',
              }}
            >
              <div
                style={{
                  width: `${Math.max(2, percent)}%`,
                  height: '100%',
                  background: 'var(--text-primary)',
                  transition: 'width 180ms ease',
                }}
              />
            </div>
            <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
              {percent}% · verifying against the GitHub release checksum
            </div>
          </div>
        )}

        {error && (
          <div style={{ fontSize: 11, color: '#d18b7b', fontFamily: 'JetBrains Mono, monospace' }}>
            {error}
          </div>
        )}

        <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
          <button type="button" className="pill-btn" onClick={onIgnore} disabled={busy}>
            Ignore
          </button>
          <button type="button" className="pill-btn" onClick={onUpdate} disabled={busy}>
            <Download size={12} style={{ marginRight: 6, verticalAlign: -2 }} />
            {busy ? 'Updating…' : 'Update now'}
          </button>
        </div>
      </div>
    </div>
  );
};
