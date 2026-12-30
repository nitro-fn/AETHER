import React, { useEffect, useRef, useState } from 'react';

export type GhostMood = 'idle' | 'thinking' | 'speaking' | 'sleepy' | 'excited' | 'wave' | 'celebrate';

interface AttendentGhostProps {
  mood: GhostMood;
  size?: number;
  onClick?: () => void;
  drawn?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

export const AttendentGhost: React.FC<AttendentGhostProps> = ({ mood, size = 68, onClick, drawn = true, className, style }) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const [eyeOffset, setEyeOffset] = useState({ x: 0, y: 0 });
  const [blinking, setBlinking] = useState(false);
  const [wink, setWink] = useState(false);

  useEffect(() => {
    const handleMove = (e: MouseEvent) => {
      if (!svgRef.current) return;
      const rect = svgRef.current.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = Math.max(-1, Math.min(1, (e.clientX - cx) / 260));
      const dy = Math.max(-1, Math.min(1, (e.clientY - cy) / 260));
      setEyeOffset({ x: dx * 2.4, y: dy * 1.8 });
    };
    window.addEventListener('mousemove', handleMove);
    return () => window.removeEventListener('mousemove', handleMove);
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      if (mood === 'sleepy') return;
      setBlinking(true);
      setTimeout(() => setBlinking(false), 140);
    }, 3400);
    return () => clearInterval(interval);
  }, [mood]);

  useEffect(() => {
    if (mood !== 'wave') { setWink(false); return; }
    const t = setInterval(() => { setWink(true); setTimeout(() => setWink(false), 220); }, 1600);
    return () => clearInterval(t);
  }, [mood]);

  const animStyle: React.CSSProperties =
    mood === 'thinking'
      ? { animation: 'ghostFloat 2.1s ease-in-out infinite, ghostGlow 1.6s ease-in-out infinite' }
      : mood === 'excited' || mood === 'celebrate'
      ? { animation: 'ghostBounce 520ms cubic-bezier(0.22, 1, 0.36, 1) infinite' }
      : mood === 'wave'
      ? { animation: 'ghostFloat 2.4s ease-in-out infinite' }
      : { animation: 'ghostFloat 3.6s ease-in-out infinite' };

  const bodyFilter = drawn ? 'url(#ghostSketch) url(#ghostAmbient)' : 'url(#ghostAmbient)';
  const strokeColor = drawn ? '#E8E7E2' : 'url(#ghostRim)';
  const strokeW = drawn ? 2.2 : 1.4;
  const outlineOpacity = drawn ? 0.95 : 1;

  return (
    <svg
      ref={svgRef}
      width={size}
      height={size}
      viewBox="0 0 100 110"
      onClick={onClick}
      className={className}
      style={{
        cursor: onClick ? 'pointer' : 'default',
        overflow: 'visible',
        ...animStyle,
        ...style,
      }}
    >
      <defs>
        <radialGradient id="titaniumGhostBody" cx="38%" cy="28%" r="72%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.96" />
          <stop offset="45%" stopColor="#F2F1EC" stopOpacity="0.92" />
          <stop offset="82%" stopColor="#D6CFC1" stopOpacity="0.84" />
          <stop offset="100%" stopColor="#B8B8B3" stopOpacity="0.78" />
        </radialGradient>
        <linearGradient id="ghostRim" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#777873" stopOpacity="0.35" />
        </linearGradient>
        <filter id="ghostAmbient" x="-25%" y="-25%" width="150%" height="160%">
          <feDropShadow dx="0" dy="6" stdDeviation="6" floodColor="#E8E7E2" floodOpacity="0.24" />
        </filter>
        {drawn && (
          <filter id="ghostSketch" x="-8%" y="-8%" width="116%" height="120%" colorInterpolationFilters="sRGB">
            <feTurbulence type="turbulence" baseFrequency="0.018" numOctaves="2" seed="7" result="noise">
              <animate attributeName="seed" values="7;11;5;9;7" dur="3.2s" repeatCount="indefinite" />
            </feTurbulence>
            <feDisplacementMap in="SourceGraphic" in2="noise" scale="1.8" xChannelSelector="R" yChannelSelector="G" />
          </filter>
        )}
      </defs>

      {/* little hand-drawn sparkles */}
      {drawn && (mood === 'excited' || mood === 'celebrate' || mood === 'wave') && (
        <g stroke="#E8E7E2" strokeWidth="1.6" strokeLinecap="round" fill="none" opacity="0.9">
          <path d="M14 24 l3 -3 M15.5 20.5 l0 6 M12.5 23.5 l6 0">
            <animateTransform attributeName="transform" type="rotate" values="0 15.5 23.5;20 15.5 23.5;0 15.5 23.5" dur="1.4s" repeatCount="indefinite" />
          </path>
          <path d="M84 18 l2.5 -2.5 M85.2 15.5 l0 5 M82.7 18 l5 0">
            <animateTransform attributeName="transform" type="rotate" values="0 85.2 18;-18 85.2 18;0 85.2 18" dur="1.8s" repeatCount="indefinite" />
          </path>
        </g>
      )}

      {/* body */}
      <g>
        {drawn && (
          <path
            d="M50 13 C31 13 20 27 20 49 L20 79 C20 84 25 87 29 82 C33 77 37 77 41 82 C45 87 55 87 59 82 C63 77 67 77 71 82 C75 87 81 84 81 79 L81 49 C81 27 69 13 50 13 Z"
            fill="none"
            stroke="#090A09"
            strokeWidth="4"
            opacity="0.22"
            transform="translate(1.5,2)"
          />
        )}
        <path
          d="M50 12 C30 12 19 26 19 48 L19 79 C19 84 25 87 29 82 C33 77 37 77 41 82 C45 87 55 87 59 82 C63 77 67 77 71 82 C75 87 81 84 81 79 L81 48 C81 26 70 12 50 12 Z"
          fill="url(#titaniumGhostBody)"
          stroke={strokeColor}
          strokeWidth={strokeW}
          strokeLinejoin="round"
          filter={bodyFilter}
          opacity={outlineOpacity}
        />

        {/* hand-drawn inner contour */}
        {drawn && (
          <path
            d="M50 18 C34 18 25 30 25 48 L25 76"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="1.2"
            strokeLinecap="round"
            opacity="0.45"
          />
        )}

        {/* specular */}
        <ellipse cx="38" cy="27" rx="10" ry="5" transform="rotate(-20 38 27)" fill="#FFFFFF" fillOpacity="0.52" />

        {/* cheeks */}
        {drawn && (
          <>
            <ellipse cx="33" cy="52" rx="3.2" ry="2" fill="#D6CFC1" fillOpacity="0.55" />
            <ellipse cx="67" cy="52" rx="3.2" ry="2" fill="#D6CFC1" fillOpacity="0.55" />
          </>
        )}

        {/* little waving arm */}
        {mood === 'wave' && (
          <g>
            <path d="M78 52 C86 46 92 42 95 36" fill="none" stroke="#E8E7E2" strokeWidth="3.2" strokeLinecap="round">
              <animateTransform attributeName="transform" type="rotate" values="-10 78 52;18 78 52;-10 78 52" dur="0.45s" repeatCount="indefinite" />
            </path>
            <circle cx="95" cy="35" r="2.4" fill="#F2F1EC" stroke="#E8E7E2" strokeWidth="1.2">
              <animateTransform attributeName="transform" type="rotate" values="-10 78 52;18 78 52;-10 78 52" dur="0.45s" repeatCount="indefinite" />
            </circle>
          </g>
        )}

        {/* eyes */}
        <g transform={`translate(${eyeOffset.x}, ${eyeOffset.y})`}>
          {mood === 'sleepy' || blinking ? (
            <>
              <path d="M35 45 Q39 48 43 45" stroke="#090A09" strokeWidth="2.2" strokeLinecap="round" fill="none" />
              <path d="M57 45 Q61 48 65 45" stroke="#090A09" strokeWidth="2.2" strokeLinecap="round" fill="none" />
            </>
          ) : wink ? (
            <>
              <path d="M35 45 Q39 48 43 45" stroke="#090A09" strokeWidth="2.2" strokeLinecap="round" fill="none" />
              <ellipse cx="61" cy="45" rx="3.4" ry="3.9" fill="#090A09" />
              <circle cx="59.8" cy="43.5" r="1.05" fill="#E8E7E2" />
            </>
          ) : (
            <>
              <ellipse cx="39" cy="45" rx="3.5" ry={mood === 'excited' || mood === 'celebrate' ? 4.4 : 4} fill="#090A09" />
              <ellipse cx="61" cy="45" rx="3.5" ry={mood === 'excited' || mood === 'celebrate' ? 4.4 : 4} fill="#090A09" />
              <circle cx="37.8" cy="43.4" r="1.1" fill="#E8E7E2" />
              <circle cx="59.8" cy="43.4" r="1.1" fill="#E8E7E2" />
              {drawn && <circle cx="40.2" cy="46.2" r="0.55" fill="#E8E7E2" opacity="0.7" />}
              {drawn && <circle cx="62.2" cy="46.2" r="0.55" fill="#E8E7E2" opacity="0.7" />}
            </>
          )}

          {/* mouth */}
          {mood === 'speaking' && (
            <g>
              <ellipse cx="50" cy="55" rx="3.4" ry="2.6" fill="#343532" fillOpacity="0.75" />
              <ellipse cx="50" cy="56" rx="1.8" ry="1.2" fill="#777873" fillOpacity="0.35" />
            </g>
          )}
          {(mood === 'excited' || mood === 'celebrate' || mood === 'wave') && (
            <path d="M45 53 Q50 58.5 55 53" stroke="#343532" strokeWidth="1.9" strokeLinecap="round" fill="none" />
          )}
          {mood === 'thinking' && <circle cx="50" cy="54.5" r="1.8" fill="#343532" fillOpacity="0.65" />}
          {(mood === 'idle' || mood === 'sleepy') && <path d="M47 54 Q50 55.5 53 54" stroke="#343532" strokeWidth="1.5" strokeLinecap="round" fill="none" opacity="0.7" />}
        </g>
      </g>
    </svg>
  );
};
