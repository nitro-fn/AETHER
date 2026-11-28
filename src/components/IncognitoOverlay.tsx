import React from 'react';

interface IncognitoOverlayProps {
  cue: number;
}

export const IncognitoOverlay: React.FC<IncognitoOverlayProps> = ({ cue }) => (
  <div className="incognito-overlay" key={cue} aria-hidden="true" data-incognito-cue={cue}>
    <div className="incognito-aura" />
    <div className="incognito-mark">
      <svg className="incognito-svg" viewBox="0 0 260 200" role="presentation">
        <defs>
          <linearGradient id="incognito-hat-gradient" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--text-primary)" stopOpacity="0.98" />
            <stop offset="1" stopColor="var(--text-secondary)" stopOpacity="0.72" />
          </linearGradient>
          <linearGradient id="incognito-lens-gradient" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="var(--text-primary)" stopOpacity="0.14" />
            <stop offset="1" stopColor="var(--accent-warm)" stopOpacity="0.38" />
          </linearGradient>
        </defs>

        <g className="incognito-hat">
          <ellipse cx="130" cy="112" rx="106" ry="18" fill="url(#incognito-hat-gradient)" />
          <path
            d="M72 108 C76 44 94 16 130 16 C166 16 184 44 188 108 C164 120 96 120 72 108 Z"
            fill="url(#incognito-hat-gradient)"
          />
          <path
            d="M76 92 C104 102 156 102 184 92 L186 106 C156 117 104 117 74 106 Z"
            fill="var(--carbon-black)"
            opacity="0.92"
          />
          <path d="M76 92 C104 102 156 102 184 92" fill="none" stroke="var(--accent-warm)" strokeWidth="2" opacity="0.75" />
        </g>

        <g className="incognito-glasses">
          <rect x="38" y="118" width="78" height="48" rx="18" fill="url(#incognito-lens-gradient)" stroke="var(--text-primary)" strokeWidth="5" />
          <rect x="144" y="118" width="78" height="48" rx="18" fill="url(#incognito-lens-gradient)" stroke="var(--text-primary)" strokeWidth="5" />
          <path d="M116 137 Q130 128 144 137" fill="none" stroke="var(--text-primary)" strokeWidth="5" strokeLinecap="round" />
          <path d="M38 133 L14 125" fill="none" stroke="var(--text-primary)" strokeWidth="5" strokeLinecap="round" />
          <path d="M222 133 L246 125" fill="none" stroke="var(--text-primary)" strokeWidth="5" strokeLinecap="round" />
        </g>

        <g className="incognito-sparkles">
          <circle cx="22" cy="70" r="3" fill="var(--accent-warm)" />
          <circle cx="238" cy="78" r="2.5" fill="var(--accent-warm)" />
          <path d="M228 38 L228 50 M222 44 L234 44" stroke="var(--accent-warm)" strokeWidth="2" strokeLinecap="round" />
          <path d="M30 36 L30 46 M25 41 L35 41" stroke="var(--accent-warm)" strokeWidth="2" strokeLinecap="round" />
        </g>
      </svg>
      <div className="incognito-shh">SHH</div>
      <div className="incognito-caption">INCOGNITO</div>
    </div>
  </div>
);
