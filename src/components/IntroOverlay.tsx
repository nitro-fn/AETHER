import React, { useEffect, useMemo, useState } from 'react';
import { AttendentGhost, GhostMood } from './AttendentGhost';

interface IntroOverlayProps {
  onDone: () => void;
}

type Phase = 'fly' | 'spin' | 'land' | 'walkthrough' | 'exit';

const STEPS = [
  {
    title: 'Address bar',
    text: 'Search the web or type a URL. Pick your engine in Settings.',
    x: 50,
    y: 12,
    align: 'center' as const,
  },
  {
    title: 'Tabs',
    text: 'Open, pin, and organize tabs. Incognito stays private.',
    x: 28,
    y: 8,
    align: 'left' as const,
  },
  {
    title: 'Attendent',
    text: 'Your built-in assistant. Ask questions, summarize pages, get help.',
    x: 82,
    y: 12,
    align: 'right' as const,
  },
  {
    title: 'Sidebar & Shield',
    text: 'Bookmarks, history, downloads, and Aegis Shield live here.',
    x: 10,
    y: 40,
    align: 'left' as const,
  },
  {
    title: 'Ready',
    text: 'You’re set. Browse fast, stay private, make it yours.',
    x: 50,
    y: 52,
    align: 'center' as const,
  },
];

export const IntroOverlay: React.FC<IntroOverlayProps> = ({ onDone }) => {
  const [phase, setPhase] = useState<Phase>('fly');
  const [step, setStep] = useState(0);

  useEffect(() => {
    const timers: number[] = [];
    timers.push(window.setTimeout(() => setPhase('spin'), 1100));
    timers.push(window.setTimeout(() => setPhase('land'), 1900));
    timers.push(window.setTimeout(() => { setPhase('walkthrough'); setStep(0); }, 2600));
    return () => timers.forEach(clearTimeout);
  }, []);

  useEffect(() => {
    if (phase !== 'walkthrough') return;
    if (step >= STEPS.length) {
      setPhase('exit');
      const t = window.setTimeout(onDone, 700);
      return () => window.clearTimeout(t);
    }
    const t = window.setTimeout(() => setStep((s) => s + 1), 2600);
    return () => window.clearTimeout(t);
  }, [phase, step, onDone]);

  const mood: GhostMood = phase === 'fly' ? 'excited' : phase === 'spin' ? 'celebrate' : phase === 'land' ? 'wave' : phase === 'walkthrough' ? 'speaking' : 'excited';
  const current = STEPS[Math.min(step, STEPS.length - 1)];

  const ghostStyle: React.CSSProperties = useMemo(() => {
    if (phase === 'fly') {
      return { left: '50%', top: '52%', transform: 'translate(-50%, -50%) scale(0.7)', animation: 'introGhostFly 1.1s cubic-bezier(0.16,1,0.3,1) forwards' };
    }
    if (phase === 'spin') {
      return { left: '50%', top: '48%', transform: 'translate(-50%, -50%) scale(1)', animation: 'introGhostSpin 0.8s ease-in-out forwards' };
    }
    if (phase === 'land') {
      return { left: '50%', top: '48%', transform: 'translate(-50%, -50%) scale(1)', animation: 'introGhostLand 0.7s cubic-bezier(0.2,0.9,0.2,1) forwards' };
    }
    if (phase === 'walkthrough') {
      return {
        left: `${current.x}%`,
        top: `${current.y}%`,
        transform: 'translate(-50%, -50%) scale(0.78)',
        transition: 'left 700ms cubic-bezier(0.22,1,0.36,1), top 700ms cubic-bezier(0.22,1,0.36,1), transform 500ms ease',
      };
    }
    return { left: '50%', top: '48%', transform: 'translate(-50%, -50%) scale(0.9)', opacity: 0, transition: 'opacity 500ms ease, transform 500ms ease' };
  }, [phase, current]);

  const bubbleStyle: React.CSSProperties = useMemo(() => {
    const base: React.CSSProperties = {
      position: 'absolute',
      maxWidth: 320,
      padding: '14px 16px',
      borderRadius: 14,
      background: 'rgba(232,231,226,0.08)',
      border: '1px solid rgba(232,231,226,0.22)',
      backdropFilter: 'blur(18px)',
      color: '#E8E7E2',
      boxShadow: '0 20px 50px rgba(0,0,0,0.35)',
      transition: 'left 700ms cubic-bezier(0.22,1,0.36,1), top 700ms cubic-bezier(0.22,1,0.36,1), opacity 300ms ease',
    };
    const left = current.align === 'right' ? `calc(${current.x}% - 340px)` : current.align === 'center' ? `calc(${current.x}% - 160px)` : `calc(${current.x}% + 40px)`;
    const top = `calc(${current.y}% + 50px)`;
    return { ...base, left, top };
  }, [current]);

  const dismiss = () => { onDone(); };

  return (
    <div className={`intro-overlay intro-${phase}`} role="dialog" aria-label="Aether welcome" onClick={dismiss} onKeyDown={(e) => { if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') dismiss(); }}>
      <div className="intro-bg" />
      <div className="intro-stars" aria-hidden="true">
        {Array.from({ length: 18 }).map((_, i) => (
          <span key={i} className="intro-star" style={{ left: `${(i * 37) % 100}%`, top: `${(i * 53) % 100}%`, animationDelay: `${(i % 6) * 0.25}s` }} />
        ))}
      </div>

      <div className="intro-brand" style={{ opacity: phase === 'walkthrough' ? 0.25 : 1 }}>
        <div className="intro-wordmark">AETHER</div>
        <div className="intro-tag">a browser with a mind of its own</div>
      </div>

      <div className="intro-ghost-wrap" style={ghostStyle}>
        <AttendentGhost mood={mood} size={160} drawn />
        <div className="intro-ghost-shadow" />
      </div>

      {phase === 'walkthrough' && step < STEPS.length && (
        <div style={bubbleStyle} key={step}>
          <div style={{ fontSize: 10, letterSpacing: '0.16em', color: '#B8B8B3', marginBottom: 6 }}>ATTENDENT // TOUR {step + 1}/{STEPS.length}</div>
          <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 6 }}>{current.title}</div>
          <div style={{ fontSize: 12.5, lineHeight: 1.6, color: '#D6D6D1' }}>{current.text}</div>
          <div style={{ display: 'flex', gap: 6, marginTop: 12 }}>
            {STEPS.map((_, i) => (
              <span key={i} style={{ width: 18, height: 3, borderRadius: 2, background: i <= step ? '#E8E7E2' : 'rgba(232,231,226,0.2)', transition: 'background 200ms ease' }} />
            ))}
          </div>
        </div>
      )}

      <button className="intro-skip" onClick={onDone} type="button">Skip</button>
    </div>
  );
};
