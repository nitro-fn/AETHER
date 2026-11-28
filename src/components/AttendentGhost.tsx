import React, { useEffect, useRef, useState } from 'react';

export type GhostMood = 'idle' | 'thinking' | 'speaking' | 'sleepy' | 'excited';

interface AttendentGhostProps {
  mood: GhostMood;
  size?: number;
  onClick?: () => void;
}

export const AttendentGhost: React.FC<AttendentGhostProps> = ({ mood, size = 68, onClick }) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const [eyeOffset, setEyeOffset] = useState({ x: 0, y: 0 });
  const [blinking, setBlinking] = useState(false);

  // Subtle cursor tracking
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

  // Natural occasional blink
  useEffect(() => {
    const interval = setInterval(() => {
      if (mood === 'sleepy') return;
      setBlinking(true);
      setTimeout(() => setBlinking(false), 140);
    }, 3800);
    return () => clearInterval(interval);
  }, [mood]);

  const animStyle: React.CSSProperties =
    mood === 'thinking'
      ? { animation: 'ghostFloat 2.1s ease-in-out infinite, ghostGlow 1.6s ease-in-out infinite' }
      : mood === 'excited'
      ? { animation: 'ghostBounce 520ms cubic-bezier(0.22, 1, 0.36, 1)' }
      : { animation: 'ghostFloat 3.6s ease-in-out infinite' };

  return (
    <svg
      ref={svgRef}
      width={size}
      height={size}
      viewBox="0 0 100 100"
      onClick={onClick}
      style={{
        cursor: onClick ? 'pointer' : 'default',
        overflow: 'visible',
        ...animStyle,
      }}
    >
      <defs>
        <radialGradient id="titaniumGhostBody" cx="38%" cy="28%" r="72%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.96" />
          <stop offset="45%" stopColor="#E8E7E2" stopOpacity="0.90" />
          <stop offset="82%" stopColor="#D6CFC1" stopOpacity="0.80" />
          <stop offset="100%" stopColor="#B8B8B3" stopOpacity="0.72" />
        </radialGradient>
        <linearGradient id="ghostRim" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#777873" stopOpacity="0.35" />
        </linearGradient>
        <filter id="ghostAmbient" x="-25%" y="-25%" width="150%" height="150%">
          <feDropShadow dx="0" dy="6" stdDeviation="6" floodColor="#E8E7E2" floodOpacity="0.24" />
        </filter>
      </defs>

      {/* Soft translucent titanium-glass ghost silhouette */}
      <path
        d="M50 12 C30 12 19 26 19 48 L19 79 C19 84 25 87 29 82 C33 77 37 77 41 82 C45 87 55 87 59 82 C63 77 67 77 71 82 C75 87 81 84 81 79 L81 48 C81 26 70 12 50 12 Z"
        fill="url(#titaniumGhostBody)"
        stroke="url(#ghostRim)"
        strokeWidth="1.4"
        filter="url(#ghostAmbient)"
      />

      {/* Subtle 3D glass specular highlight */}
      <ellipse cx="38" cy="27" rx="10" ry="5" transform="rotate(-20 38 27)" fill="#FFFFFF" fillOpacity="0.52" />

      {/* Eyes */}
      <g transform={`translate(${eyeOffset.x}, ${eyeOffset.y})`}>
        {mood === 'sleepy' || blinking ? (
          <>
            <path d="M35 45 Q39 48 43 45" stroke="#090A09" strokeWidth="2.1" strokeLinecap="round" fill="none" />
            <path d="M57 45 Q61 48 65 45" stroke="#090A09" strokeWidth="2.1" strokeLinecap="round" fill="none" />
          </>
        ) : (
          <>
            <ellipse cx="39" cy="45" rx="3.4" ry={mood === 'excited' ? 4.3 : 3.9} fill="#090A09" />
            <ellipse cx="61" cy="45" rx="3.4" ry={mood === 'excited' ? 4.3 : 3.9} fill="#090A09" />
            <circle cx="37.8" cy="43.5" r="1.05" fill="#E8E7E2" />
            <circle cx="59.8" cy="43.5" r="1.05" fill="#E8E7E2" />
          </>
        )}

        {/* Cute subtle expression */}
        {mood === 'speaking' && (
          <ellipse cx="50" cy="54" rx="3" ry="2.2" fill="#343532" fillOpacity="0.75" />
        )}
        {mood === 'excited' && (
          <path d="M46 53 Q50 57.5 54 53" stroke="#343532" strokeWidth="1.8" strokeLinecap="round" fill="none" />
        )}
        {mood === 'thinking' && (
          <circle cx="50" cy="54.5" r="1.6" fill="#343532" fillOpacity="0.65" />
        )}
      </g>
    </svg>
  );
};
