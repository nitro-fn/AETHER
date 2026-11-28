import React from 'react';

interface WindowControlsProps {
  isMaximized: boolean;
  isFullScreen: boolean;
}

export const WindowControls: React.FC<WindowControlsProps> = ({ isMaximized, isFullScreen }) => {
  return (
    <div className="no-drag" style={{ display: 'flex', alignItems: 'center', gap: 2, height: '100%' }}>
      <button
        className="icon-btn"
        title="Toggle Fullscreen (F11)"
        onClick={() => window.aether?.window.toggleFullscreen()}
        style={{ width: 32, height: 28, borderRadius: 6 }}
      >
        <svg width="13" height="13" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.25">
          {isFullScreen ? (
            <>
              <path d="M5 1.5V5H1.5" />
              <path d="M9 1.5V5H12.5" />
              <path d="M5 12.5V9H1.5" />
              <path d="M9 12.5V9H12.5" />
            </>
          ) : (
            <>
              <path d="M1.5 5V1.5H5" />
              <path d="M12.5 5V1.5H9" />
              <path d="M1.5 9V12.5H5" />
              <path d="M12.5 9V12.5H9" />
            </>
          )}
        </svg>
      </button>

      <button
        className="icon-btn"
        title="Minimize"
        onClick={() => window.aether?.window.minimize()}
        style={{ width: 34, height: 28, borderRadius: 6 }}
      >
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.3">
          <line x1="2" y1="6" x2="10" y2="6" />
        </svg>
      </button>

      <button
        className="icon-btn"
        title={isMaximized ? 'Restore' : 'Maximize'}
        onClick={() => window.aether?.window.maximize()}
        style={{ width: 34, height: 28, borderRadius: 6 }}
      >
        <svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.25">
          {isMaximized ? (
            <>
              <rect x="3.5" y="1.5" width="7" height="7" rx="1.2" />
              <path d="M1.5 4.5V9.5C1.5 10.05 1.95 10.5 2.5 10.5H7.5" />
            </>
          ) : (
            <rect x="1.8" y="1.8" width="8.4" height="8.4" rx="1.4" />
          )}
        </svg>
      </button>

      <button
        className="icon-btn"
        title="Close"
        onClick={() => window.aether?.window.close()}
        style={{ width: 34, height: 28, borderRadius: 6 }}
        onMouseEnter={(e) => {
          e.currentTarget.style.background = 'rgba(214, 207, 193, 0.22)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.background = 'transparent';
        }}
      >
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.3">
          <line x1="2.5" y1="2.5" x2="9.5" y2="9.5" />
          <line x1="9.5" y1="2.5" x2="2.5" y2="9.5" />
        </svg>
      </button>
    </div>
  );
};
