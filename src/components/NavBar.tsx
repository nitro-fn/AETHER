import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Download,
  Eye,
  Lock,
  PanelLeft,
  PictureInPicture2,
  Puzzle,
  RotateCw,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Store,
  Sun,
  Moon,
  X,
} from 'lucide-react';
import { BrowserSettings, TabInfo } from '../types';

interface NavBarProps {
  activeTab: TabInfo | null;
  settings: BrowserSettings;
  isBookmarked: boolean;
  attendentOpen: boolean;
  miniPlayerOpen?: boolean;
  miniPlayerPinned?: boolean;
  miniAvailable?: boolean;
  onOpenMiniPlayer?: () => void;
  shieldBlocked?: number;
  urlInputRef: React.RefObject<HTMLInputElement>;
  onNavigate: (url: string) => void;
  onBack: () => void;
  onForward: () => void;
  onReload: () => void;
  onStop: () => void;
  onToggleBookmark: () => void;
  onToggleSidebar: () => void;
  onOpenInternal: (page: string) => void;
  onToggleTheme: () => void;
  onToggleTransparency: () => void;
  onOpacityChange: (val: number) => void;
  onToggleAttendent: () => void;
}

export const NavBar: React.FC<NavBarProps> = ({
  activeTab,
  settings,
  isBookmarked,
  attendentOpen,
  miniPlayerOpen = false,
  miniPlayerPinned = true,
  miniAvailable = false,
  onOpenMiniPlayer,
  shieldBlocked = 0,
  urlInputRef,
  onNavigate,
  onBack,
  onForward,
  onReload,
  onStop,
  onToggleBookmark,
  onToggleSidebar,
  onOpenInternal,
  onToggleTheme,
  onToggleTransparency,
  onOpacityChange,
  onToggleAttendent,
}) => {
  const [address, setAddress] = useState('');
  const [focused, setFocused] = useState(false);
  const [showGlassPopover, setShowGlassPopover] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!focused && activeTab) {
      const url = activeTab.url;
      if (url === 'aether://newtab') setAddress('');
      else if (url.startsWith('aether://search?q=')) {
        setAddress(decodeURIComponent(url.slice('aether://search?q='.length)));
      } else setAddress(url);
    }
  }, [activeTab?.url, focused]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setShowGlassPopover(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onNavigate(address);
    urlInputRef.current?.blur();
  };

  return (
    <div
      className="no-drag"
      style={{
        height: 46,
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: '0 12px',
        borderBottom: '1px solid var(--border-hairline)',
        background: settings.transparencyEnabled ? 'var(--bg-chrome-glass)' : 'var(--bg-chrome)',
        backdropFilter: 'blur(24px)',
        transition: 'background 250ms ease',
      }}
    >
      {/* Left Navigation Controls */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
        <button
          className={`icon-btn ${settings.sidebarOpen ? 'active' : ''}`}
          onClick={onToggleSidebar}
          title="Toggle Sidebar (Ctrl+B)"
        >
          <PanelLeft size={15} strokeWidth={1.4} />
        </button>

        <button className="icon-btn" onClick={onBack} disabled={!activeTab?.canGoBack} title="Back">
          <ArrowLeft size={15} strokeWidth={1.4} />
        </button>

        <button className="icon-btn" onClick={onForward} disabled={!activeTab?.canGoForward} title="Forward">
          <ArrowRight size={15} strokeWidth={1.4} />
        </button>

        <button
          className="icon-btn"
          onClick={activeTab?.isLoading ? onStop : onReload}
          title={activeTab?.isLoading ? 'Stop' : 'Reload (Ctrl+R)'}
        >
          {activeTab?.isLoading ? <X size={14} strokeWidth={1.5} /> : <RotateCw size={14} strokeWidth={1.4} />}
        </button>
      </div>

      {/* Centerpiece Pill Address & Search Bar */}
      <form
        onSubmit={handleSubmit}
        style={{
          flex: 1,
          maxWidth: focused ? 820 : 720,
          margin: '0 auto',
          height: 32,
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          padding: '0 12px',
          borderRadius: 999,
          border: focused ? '1px solid var(--border-strong)' : '1px solid var(--border-hairline)',
          background: focused ? 'var(--bg-elevated)' : 'var(--bg-surface)',
          transition: 'all 220ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        <span
          title={activeTab?.isSecure ? 'Connection is secure' : 'Not secure'}
          style={{ display: 'flex', alignItems: 'center', color: activeTab?.isSecure ? 'var(--text-secondary)' : 'var(--accent-warm)' }}
        >
          {activeTab?.isSecure ? <Lock size={12} strokeWidth={1.6} /> : <ShieldAlert size={12} strokeWidth={1.6} />}
        </span>

        <input
          ref={urlInputRef}
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          onFocus={(e) => {
            setFocused(true);
            e.target.select();
          }}
          onBlur={() => setFocused(false)}
          placeholder={settings.searchEngine === 'aether' ? 'Ask Aether Search' : `Search with ${settings.searchEngine === 'custom' ? (settings.customSearchEngines?.[0]?.name || 'Custom Engine') : settings.searchEngine} or enter address`}
          style={{
            flex: 1,
            background: 'transparent',
            border: 'none',
            outline: 'none',
            color: 'var(--text-primary)',
            fontSize: 12.5,
            fontFamily: 'inherit',
            letterSpacing: '0.01em',
          }}
        />

        {activeTab && !activeTab.url.startsWith('aether://') && (
          <button
            type="button"
            onClick={onToggleBookmark}
            title={isBookmarked ? 'Remove Bookmark' : 'Bookmark Page'}
            style={{
              background: 'transparent',
              border: 'none',
              cursor: 'pointer',
              display: 'flex',
              color: isBookmarked ? 'var(--accent-warm)' : 'var(--text-muted)',
              padding: 2,
            }}
          >
            <Bookmark size={13} fill={isBookmarked ? 'currentColor' : 'none'} strokeWidth={1.5} />
          </button>
        )}
      </form>

      {/* Right Toolbar Actions */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 3, position: 'relative' }} ref={popoverRef}>
        <button
          className={`icon-btn ${settings.transparencyEnabled ? 'active' : ''}`}
          onClick={() => setShowGlassPopover((v) => !v)}
          title="Transparency Mode & Glass Controls"
        >
          <Eye size={15} strokeWidth={1.4} />
        </button>

        {showGlassPopover && (
          <div
            className="animate-panel"
            style={{
              position: 'absolute',
              top: 38,
              right: 90,
              width: 248,
              padding: 14,
              borderRadius: 14,
              border: '1px solid var(--border-strong)',
              background: 'var(--bg-elevated)',
              backdropFilter: 'blur(28px)',
              boxShadow: 'var(--shadow-glass)',
              zIndex: 100,
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: 12, fontWeight: 600 }}>Transparency Mode</span>
              <button
                onClick={onToggleTransparency}
                className="pill-btn"
                style={{
                  padding: '3px 10px',
                  fontSize: 11,
                  background: settings.transparencyEnabled ? 'var(--text-primary)' : 'var(--bg-surface)',
                  color: settings.transparencyEnabled ? 'var(--pure-black)' : 'var(--text-primary)',
                }}
              >
                {settings.transparencyEnabled ? 'ON' : 'OFF'}
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-secondary)' }}>
                <span>Window Opacity</span>
                <span style={{ fontFamily: 'JetBrains Mono, monospace' }}>{Math.round(settings.windowOpacity * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.4}
                max={1}
                step={0.02}
                value={settings.windowOpacity}
                onChange={(e) => onOpacityChange(parseFloat(e.target.value))}
                style={{ width: '100%', accentColor: 'var(--titanium-white)' }}
              />
            </div>

            <div style={{ fontSize: 10.5, color: 'var(--text-muted)', lineHeight: 1.4 }}>
              Uses native Windows DWM composition & layered window alpha so your desktop shows through.
            </div>
          </div>
        )}

        <button
          className={`icon-btn ${miniPlayerOpen ? 'active' : ''}`}
          onClick={onOpenMiniPlayer}
          disabled={!miniAvailable}
          title={
            miniAvailable
              ? miniPlayerOpen
                ? `YouTube Mini Player â€” ${miniPlayerPinned ? 'Pinned' : 'Unpinned'} (Ctrl+Shift+M)`
                : 'Open YouTube Mini Player (Ctrl+Shift+M)'
              : 'Open a YouTube video to use Mini Player'
          }
        >
          <PictureInPicture2 size={15} strokeWidth={1.4} />
        </button>

        <button className="icon-btn" onClick={onToggleTheme} title={`Switch to ${settings.theme === 'dark' ? 'Light' : 'Dark'} Mode`}>
          {settings.theme === 'dark' ? <Sun size={14} strokeWidth={1.4} /> : <Moon size={14} strokeWidth={1.4} />}
        </button>

        <button className="icon-btn" onClick={() => onOpenInternal('aether://downloads')} title="Downloads">
          <Download size={14} strokeWidth={1.4} />
        </button>

        <span style={{ position: 'relative', display: 'inline-flex' }}>
          <button
            className={`icon-btn ${shieldBlocked > 0 ? 'active' : ''}`}
            onClick={() => onOpenInternal('aether://adblock')}
            title={`Aegis Shield â€” ${shieldBlocked} request${shieldBlocked === 1 ? '' : 's'} blocked this session`}
          >
            <ShieldCheck size={15} strokeWidth={1.4} />
          </button>
          {shieldBlocked > 0 && (
            <span
              style={{
                position: 'absolute',
                top: -2,
                right: -3,
                minWidth: 14,
                height: 14,
                padding: '0 3px',
                borderRadius: 999,
                background: 'var(--text-primary)',
                color: 'var(--pure-black)',
                fontSize: 8.5,
                fontWeight: 700,
                lineHeight: 1,
                display: 'grid',
                placeItems: 'center',
                pointerEvents: 'none',
                fontFamily: 'JetBrains Mono, monospace',
              }}
            >
              {shieldBlocked > 99 ? '99+' : shieldBlocked}
            </span>
          )}
        </span>

        <button className="icon-btn" onClick={() => onOpenInternal('aether://store')} title="Extension Store">
          <Store size={14} strokeWidth={1.4} />
        </button>

        <button className="icon-btn" onClick={() => onOpenInternal('aether://extensions')} title="Extensions">
          <Puzzle size={14} strokeWidth={1.4} />
        </button>

        <button className="icon-btn" onClick={() => onOpenInternal('aether://settings')} title="Settings (Ctrl+,)">
          <Settings size={14} strokeWidth={1.4} />
        </button>

        <button
          className={`pill-btn ${attendentOpen ? 'active' : ''}`}
          onClick={onToggleAttendent}
          title="ATTENDENT AI Companion (Ctrl+Shift+A)"
          style={{
            marginLeft: 4,
            padding: '5px 11px',
            borderColor: attendentOpen ? 'var(--border-strong)' : 'var(--border-hairline)',
            background: attendentOpen ? 'var(--bg-tab-active)' : 'var(--bg-surface)',
          }}
        >
          <Sparkles size={13} strokeWidth={1.5} />
          <span style={{ fontSize: 11.5 }}>Attendent</span>
        </button>
      </div>
    </div>
  );
};
