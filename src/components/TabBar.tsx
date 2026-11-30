import React, { useEffect, useRef, useState } from 'react';
import { Folder, Glasses, Lock, Pin, Plus, X } from 'lucide-react';
import { BrowserSettings, TabGroup, TabInfo } from '../types';

interface TabBarProps {
  tabs: TabInfo[];
  groups: TabGroup[];
  activeTabId: string | null;
  vertical: boolean;
  customization: BrowserSettings;
  showPreviews: boolean;
  onSelect: (id: string) => void;
  onClose: (id: string) => void;
  onNewTab: () => void;
  onContextMenu: (id: string) => void;
  onToggleGroup: (groupId: string) => void;
  onRequestPreview: (id: string) => void;
}

interface PreviewState {
  tab: TabInfo;
  left: number;
  top: number;
  vertical: boolean;
}

function hexToRgba(hex: string, alpha: number): string {
  const value = String(hex || '').trim();
  if (!/^#[0-9a-f]{6}$/i.test(value)) return `rgba(214, 207, 193, ${Math.max(0, Math.min(1, alpha))})`;
  const r = parseInt(value.slice(1, 3), 16);
  const g = parseInt(value.slice(3, 5), 16);
  const b = parseInt(value.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha))})`;
}

function cssUrl(value: string): string {
  if (!value) return 'none';
  return `url("${value.replace(/"/g, '%22').replace(/[\r\n]/g, '')}")`;
}

function cssFit(fit: BrowserSettings['tabBackgroundFit']): string {
  if (fit === 'stretch') return '100% 100%';
  if (fit === 'tile') return 'auto';
  return fit;
}

function radiusFor(shape: BrowserSettings['tabShape'], radius: number): number {
  if (shape === 'flat') return 0;
  if (shape === 'pill') return 999;
  if (shape === 'soft') return Math.min(20, radius + 5);
  return radius;
}

function transitionFor(settings: BrowserSettings): string {
  switch (settings.tabAnimation) {
    case 'instant':
      return 'none';
    case 'snap':
      return 'all 80ms linear';
    case 'elastic':
      return 'all 340ms cubic-bezier(0.2, 1.4, 0.4, 1)';
    default:
      return 'all 180ms cubic-bezier(0.22, 1, 0.36, 1)';
  }
}

function hoverTransform(settings: BrowserSettings, hovered: boolean): string {
  if (!hovered) return 'none';
  switch (settings.tabHoverEffect) {
    case 'lift':
      return 'translateY(-2px)';
    case 'glow':
      return 'translateY(-1px) scale(1.01)';
    case 'slide':
      return 'translateX(2px)';
    default:
      return 'none';
  }
}

function stripBackground(settings: BrowserSettings): React.CSSProperties {
  const opacity = settings.tabStripBackgroundOpacity;
  const color = settings.tabStripBackgroundColor || '#D6CFC1';
  switch (settings.tabStripBackgroundMode) {
    case 'solid':
      return { background: hexToRgba(color, opacity) };
    case 'gradient':
      return { background: `linear-gradient(135deg, ${hexToRgba(color, opacity)}, ${hexToRgba(color, opacity * 0.2)})` };
    case 'image':
      return {
        backgroundImage: `linear-gradient(rgba(9, 10, 9, ${1 - opacity}), rgba(9, 10, 9, ${1 - opacity})), ${cssUrl(
          settings.tabStripBackgroundImage
        )}`,
        backgroundSize: cssFit(settings.tabBackgroundFit),
        backgroundPosition: settings.tabBackgroundPosition,
        backdropFilter: `blur(${settings.tabStripBlur}px)`,
      };
    default:
      return {};
  }
}

function tabStyle(
  settings: BrowserSettings,
  active: boolean,
  hovered: boolean,
  vertical: boolean
): React.CSSProperties {
  const opacity = active
    ? settings.tabBackgroundOpacity
    : settings.tabBackgroundOpacity * settings.tabInactiveOpacity;
  const baseColor = settings.tabBackgroundColor || '#D6CFC1';
  let background: string;
  let backdropFilter: string | undefined;

  switch (settings.tabBackgroundMode) {
    case 'solid':
      background = hexToRgba(baseColor, opacity);
      break;
    case 'glass':
      background = hexToRgba(baseColor, opacity * 0.72);
      backdropFilter = `blur(${settings.tabBackgroundBlur}px) saturate(130%)`;
      break;
    case 'gradient':
      background = `linear-gradient(135deg, ${hexToRgba(baseColor, opacity)}, ${hexToRgba(
        baseColor,
        opacity * 0.28
      )})`;
      break;
    case 'image':
      background = `linear-gradient(rgba(9, 10, 9, ${1 - settings.tabBackgroundOpacity}), rgba(9, 10, 9, ${
        1 - settings.tabBackgroundOpacity
      })), ${cssUrl(settings.tabBackgroundImage)}`;
      backdropFilter = `brightness(${settings.tabBackgroundBrightness})`;
      break;
    default:
      background = active
        ? 'var(--bg-tab-active)'
        : hovered
          ? 'var(--bg-surface-hover)'
          : 'transparent';
  }

  const borderColor =
    active && settings.tabIndicator === 'border' ? 'var(--accent-warm)' : settings.tabBorderColor || 'var(--border-strong)';
  const borderWidth = settings.tabIndicator === 'border' && active ? Math.max(1, settings.tabBorderWidth) : settings.tabBorderWidth;
  const sideBorder = `${borderWidth}px solid ${active ? borderColor : 'transparent'}`;
  let boxShadow = active && settings.tabShadow > 0 ? `0 2px ${settings.tabShadow}px rgba(0, 0, 0, 0.46)` : 'none';
  let borderBottom = sideBorder;
  let borderTop = sideBorder;

  if (active) {
    if (settings.tabIndicator === 'underline') borderBottom = '2px solid var(--accent-warm)';
    if (settings.tabIndicator === 'top') borderTop = '2px solid var(--accent-warm)';
    if (settings.tabIndicator === 'glow') {
      boxShadow = `0 0 16px var(--user-accent), 0 2px ${settings.tabShadow}px rgba(0, 0, 0, 0.46)`;
    }
  }

  return {
    position: 'relative',
    display: 'flex',
    alignItems: 'center',
    justifyContent: settings.verticalTabAlign === 'left' ? 'flex-start' : settings.verticalTabAlign,
    gap: 8,
    height: settings.tabHeight,
    minWidth: vertical ? settings.verticalTabWidth : undefined,
    maxWidth: vertical ? settings.verticalTabWidth : undefined,
    width: vertical ? settings.verticalTabWidth : undefined,
    flex: vertical ? '0 0 auto' : `1 1 ${settings.tabWidth}px`,
    padding: '0 10px',
    borderRadius: radiusFor(settings.tabShape, settings.tabRadius),
    background,
    backgroundSize: cssFit(settings.tabBackgroundFit),
    backgroundPosition: settings.tabBackgroundPosition,
    backdropFilter,
    borderLeft: sideBorder,
    borderRight: active ? sideBorder : '1px solid var(--border-hairline)',
    borderBottom,
    borderTop,
    color: settings.tabTextColor
      ? hexToRgba(settings.tabTextColor, active ? 1 : settings.tabInactiveOpacity)
      : active
        ? 'var(--text-primary)'
        : 'var(--text-secondary)',
    opacity: active || settings.tabTextColor ? 1 : settings.tabInactiveOpacity,
    cursor: 'pointer',
    fontFamily: settings.tabFontFamily || undefined,
    fontSize: settings.tabFontSize,
    fontWeight: settings.tabFontWeight,
    fontStyle: settings.tabFontStyle,
    textTransform: settings.tabTextTransform,
    letterSpacing: `${settings.tabLetterSpacing}px`,
    boxShadow,
    transform: hoverTransform(settings, hovered),
    transition: transitionFor(settings),
  };
}

export const TabBar: React.FC<TabBarProps> = ({
  tabs,
  groups,
  activeTabId,
  vertical,
  customization,
  showPreviews,
  onSelect,
  onClose,
  onNewTab,
  onContextMenu,
  onToggleGroup,
  onRequestPreview,
}) => {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [preview, setPreview] = useState<PreviewState | null>(null);
  const previewTimer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (previewTimer.current !== null) window.clearTimeout(previewTimer.current);
    },
    []
  );

  const clearPreview = () => {
    if (previewTimer.current !== null) {
      window.clearTimeout(previewTimer.current);
      previewTimer.current = null;
    }
    setPreview(null);
  };

  const handleMouseEnter = (tab: TabInfo, event: React.MouseEvent<HTMLElement>, rail: boolean) => {
    setHoveredId(tab.id);
    if (!showPreviews || tab.url.startsWith('aether://')) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (previewTimer.current !== null) window.clearTimeout(previewTimer.current);
    previewTimer.current = window.setTimeout(() => {
      onRequestPreview(tab.id);
      setPreview({
        tab,
        left: rail ? rect.right + 10 : rect.left,
        top: rect.bottom + 8,
        vertical: rail,
      });
      previewTimer.current = null;
    }, customization.tabPreviewDelay);
  };

  const renderPreview = () => {
    if (!preview || !preview.tab.previewDataUrl) return null;
    const width = customization.tabPreviewWidth;
    const height = customization.tabPreviewHeight;
    const left = Math.max(8, Math.min(preview.left, window.innerWidth - width - 12));
    const top = Math.max(8, Math.min(preview.top, window.innerHeight - height - 46));
    return (
      <div
        className="animate-panel"
        style={{
          position: 'fixed',
          left,
          top,
          width,
          padding: 6,
          borderRadius: 12,
          border: '1px solid var(--border-strong)',
          background: 'var(--bg-elevated)',
          boxShadow: '0 22px 60px rgba(0, 0, 0, 0.62)',
          pointerEvents: 'none',
          zIndex: 9999,
        }}
      >
        <img
          src={preview.tab.previewDataUrl}
          alt=""
          style={{ width: '100%', height, objectFit: 'cover', borderRadius: 8, opacity: customization.tabPreviewOpacity }}
        />
        <div
          style={{
            padding: '6px 4px 2px',
            fontSize: 10.5,
            color: 'var(--text-secondary)',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {preview.tab.title || preview.tab.url}
        </div>
      </div>
    );
  };

  if (vertical) {
    return (
      <div
        className="no-drag"
        style={{
          width: customization.verticalTabWidth,
          height: '100%',
          borderRight: '1px solid var(--border-hairline)',
          background: 'var(--bg-chrome-glass)',
          backdropFilter: 'blur(24px)',
          ...stripBackground(customization),
          display: 'flex',
          flexDirection: 'column',
          padding: '10px 8px',
          gap: customization.verticalTabGap,
          flexShrink: 0,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '2px 6px 6px',
            borderBottom: '1px solid var(--border-hairline)',
          }}
        >
          <span style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.08em', color: 'var(--text-muted)' }}>
            TABS ({tabs.length})
          </span>
          <button className="icon-btn" onClick={onNewTab} title="New Tab (Ctrl+T)" style={{ width: 26, height: 26 }}>
            <Plus size={14} strokeWidth={1.5} />
          </button>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: customization.verticalTabGap }}>
          {groups.map((grp) => {
            const grpTabs = tabs.filter((t) => t.groupId === grp.id);
            if (grpTabs.length === 0) return null;
            return (
              <div key={grp.id} style={{ display: 'flex', flexDirection: 'column', gap: customization.verticalTabGap }}>
                {customization.tabShowGroupLabels && (
                  <button
                    onClick={() => onToggleGroup(grp.id)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '4px 8px',
                      background: 'transparent',
                      border: 'none',
                      color: 'var(--text-muted)',
                      fontSize: 11,
                      fontWeight: 500,
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <Folder size={12} />
                    <span>{grp.name}</span>
                    <span style={{ marginLeft: 'auto', opacity: 0.6 }}>{grp.collapsed ? `+${grpTabs.length}` : ''}</span>
                  </button>
                )}
                {!grp.collapsed &&
                  grpTabs.map((tab) => (
                    <VerticalTabRow
                      key={tab.id}
                      tab={tab}
                      settings={customization}
                      active={tab.id === activeTabId}
                      hovered={hoveredId === tab.id}
                      onSelect={() => onSelect(tab.id)}
                      onClose={() => onClose(tab.id)}
                      onContextMenu={() => onContextMenu(tab.id)}
                      onMouseEnter={(event) => handleMouseEnter(tab, event, true)}
                      onMouseLeave={clearPreview}
                    />
                  ))}
              </div>
            );
          })}

          {tabs
            .filter((t) => !t.groupId)
            .map((tab) => (
              <VerticalTabRow
                key={tab.id}
                tab={tab}
                settings={customization}
                active={tab.id === activeTabId}
                hovered={hoveredId === tab.id}
                onSelect={() => onSelect(tab.id)}
                onClose={() => onClose(tab.id)}
                onContextMenu={() => onContextMenu(tab.id)}
                onMouseEnter={(event) => handleMouseEnter(tab, event, true)}
                onMouseLeave={clearPreview}
              />
            ))}
        </div>
        {renderPreview()}
      </div>
    );
  }

  return (
    <>
      <div
        className="no-drag"
        style={{
          display: 'flex',
          alignItems: 'flex-end',
          gap: customization.tabSpacing,
          height: '100%',
          flex: 1,
          minWidth: 0,
          overflowX: 'auto',
          paddingTop: 6,
          ...stripBackground(customization),
        }}
      >
        {tabs.map((tab) => {
          const active = tab.id === activeTabId;
          const grp = tab.groupId ? groups.find((g) => g.id === tab.groupId) : null;
          const hovered = hoveredId === tab.id;

          return (
            <div
              key={tab.id}
              className={customization.tabAnimation === 'instant' ? '' : 'animate-tab'}
              data-active={active ? 'true' : 'false'}
              onClick={() => onSelect(tab.id)}
              onContextMenu={(e) => {
                e.preventDefault();
                onContextMenu(tab.id);
              }}
              onMouseEnter={(event) => handleMouseEnter(tab, event, false)}
              onMouseLeave={() => {
                setHoveredId(null);
                clearPreview();
              }}
              style={{
                ...tabStyle(customization, active, hovered, false),
                minWidth: tab.pinned ? 38 : customization.tabMinWidth,
                maxWidth: tab.pinned ? 38 : customization.tabMaxWidth,
                flex: tab.pinned ? '0 0 38px' : `1 1 ${customization.tabWidth}px`,
              }}
            >
              {tab.isPrivate && <Glasses size={11} style={{ color: 'var(--accent-warm)', flexShrink: 0 }} />}
              {customization.tabShowSecureIcon && tab.isSecure && !tab.isPrivate && (
                <Lock size={10} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
              )}
              {customization.tabShowFavicon && !tab.isPrivate && tab.favicon ? (
                <img
                  src={tab.favicon}
                  alt=""
                  style={{
                    width: customization.tabFaviconSize,
                    height: customization.tabFaviconSize,
                    borderRadius: 3,
                    flexShrink: 0,
                    opacity: tab.isLoading ? 0.5 : 1,
                  }}
                />
              ) : (
                customization.tabShowFavicon &&
                !tab.isPrivate && (
                  <div
                    style={{
                      width: Math.max(10, customization.tabFaviconSize - 2),
                      height: Math.max(10, customization.tabFaviconSize - 2),
                      borderRadius: radiusFor(customization.tabShape, 4),
                      border: '1px solid var(--border-strong)',
                      flexShrink: 0,
                      opacity: tab.isLoading ? 0.9 : 0.55,
                    }}
                  />
                )
              )}

              {customization.tabShowTitle && !tab.pinned && (
                <span
                  style={{
                    fontSize: 'inherit',
                    fontWeight: 'inherit',
                    fontFamily: 'inherit',
                    fontStyle: 'inherit',
                    textTransform: 'inherit',
                    letterSpacing: 'inherit',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    flex: 1,
                  }}
                >
                  {customization.tabShowGroupLabels && grp ? `[${grp.name}] ` : ''}
                  {tab.title || 'New Tab'}
                </span>
              )}

              {tab.pinned && <Pin size={10} style={{ opacity: 0.6, position: 'absolute', right: 4, top: 4 }} />}

              {customization.tabShowCloseButton && !tab.pinned && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onClose(tab.id);
                  }}
                  title="Close Tab (Ctrl+W)"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: 18,
                    height: 18,
                    borderRadius: radiusFor(customization.tabShape, 5),
                    border: 'none',
                    background: 'transparent',
                    color: 'inherit',
                    cursor: 'pointer',
                    opacity: !customization.tabCloseOnHover || active || hovered ? 0.85 : 0,
                    transition: 'opacity 140ms ease, background 140ms ease',
                  }}
                >
                  <X size={11} strokeWidth={1.6} />
                </button>
              )}
            </div>
          );
        })}

        <button
          className="icon-btn"
          onClick={onNewTab}
          title="New Tab (Ctrl+T)"
          style={{ width: 28, height: 28, marginBottom: 2, marginLeft: 4, flexShrink: 0 }}
        >
          <Plus size={14} strokeWidth={1.4} />
        </button>
      </div>
      {renderPreview()}
    </>
  );
};

const VerticalTabRow: React.FC<{
  tab: TabInfo;
  settings: BrowserSettings;
  active: boolean;
  hovered: boolean;
  onSelect: () => void;
  onClose: () => void;
  onContextMenu: () => void;
  onMouseEnter: (event: React.MouseEvent<HTMLElement>) => void;
  onMouseLeave: () => void;
}> = ({ tab, settings, active, hovered, onSelect, onClose, onContextMenu, onMouseEnter, onMouseLeave }) => (
  <div
    data-active={active ? 'true' : 'false'}
    onClick={onSelect}
    onContextMenu={(e) => {
      e.preventDefault();
      onContextMenu();
    }}
    onMouseEnter={onMouseEnter}
    onMouseLeave={onMouseLeave}
    style={{
      ...tabStyle(settings, active, hovered, true),
      height: settings.verticalTabHeight,
      padding: '6px 9px',
      borderRadius: radiusFor(settings.tabShape, settings.tabRadius),
      fontSize: settings.tabFontSize,
    }}
  >
    {tab.isPrivate ? (
      <Glasses size={12} style={{ color: 'var(--accent-warm)', flexShrink: 0 }} />
    ) : (
      settings.tabShowFavicon &&
      (tab.favicon ? (
        <img
          src={tab.favicon}
          alt=""
          style={{ width: settings.tabFaviconSize, height: settings.tabFaviconSize, borderRadius: 3, flexShrink: 0 }}
        />
      ) : (
        <div
          style={{
            width: Math.max(10, settings.tabFaviconSize - 2),
            height: Math.max(10, settings.tabFaviconSize - 2),
            borderRadius: 3,
            border: '1px solid var(--border-strong)',
            flexShrink: 0,
          }}
        />
      ))
    )}
    {settings.tabShowTitle && (
      <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {settings.tabShowGroupLabels && tab.groupId ? `[${tab.groupId}] ` : ''}
        {tab.title || 'New Tab'}
      </span>
    )}
    {settings.tabShowCloseButton && (
      <button
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
        style={{
          background: 'transparent',
          border: 'none',
          color: 'inherit',
          cursor: 'pointer',
          display: 'flex',
          padding: 2,
          opacity: !settings.tabCloseOnHover || active || hovered ? 0.85 : 0,
        }}
      >
        <X size={11} />
      </button>
    )}
  </div>
);
