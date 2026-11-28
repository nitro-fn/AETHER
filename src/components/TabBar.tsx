import React, { useState } from 'react';
import { Plus, Pin, X, Glasses, Folder } from 'lucide-react';
import { TabGroup, TabInfo } from '../types';

interface TabBarProps {
  tabs: TabInfo[];
  groups: TabGroup[];
  activeTabId: string | null;
  vertical: boolean;
  showPreviews: boolean;
  onSelect: (id: string) => void;
  onClose: (id: string) => void;
  onNewTab: () => void;
  onContextMenu: (id: string) => void;
  onToggleGroup: (groupId: string) => void;
  onRequestPreview: (id: string) => void;
}

export const TabBar: React.FC<TabBarProps> = ({
  tabs,
  groups,
  activeTabId,
  vertical,
  showPreviews,
  onSelect,
  onClose,
  onNewTab,
  onContextMenu,
  onToggleGroup,
  onRequestPreview,
}) => {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const handleMouseEnter = (tab: TabInfo) => {
    setHoveredId(tab.id);
    if (showPreviews && !tab.url.startsWith('aether://')) {
      onRequestPreview(tab.id);
    }
  };

  if (vertical) {
    return (
      <div
        style={{
          width: 224,
          height: '100%',
          borderRight: '1px solid var(--border-hairline)',
          background: 'var(--bg-chrome-glass)',
          backdropFilter: 'blur(24px)',
          display: 'flex',
          flexDirection: 'column',
          padding: '10px 8px',
          gap: 6,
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

        <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4 }}>
          {groups.map((grp) => {
            const grpTabs = tabs.filter((t) => t.groupId === grp.id);
            if (grpTabs.length === 0) return null;
            return (
              <div key={grp.id} style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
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
                {!grp.collapsed &&
                  grpTabs.map((tab) => (
                    <VerticalTabRow
                      key={tab.id}
                      tab={tab}
                      active={tab.id === activeTabId}
                      onSelect={() => onSelect(tab.id)}
                      onClose={() => onClose(tab.id)}
                      onContextMenu={() => onContextMenu(tab.id)}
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
                active={tab.id === activeTabId}
                onSelect={() => onSelect(tab.id)}
                onClose={() => onClose(tab.id)}
                onContextMenu={() => onContextMenu(tab.id)}
              />
            ))}
        </div>
      </div>
    );
  }

  // Horizontal Hairline Tabs (inspired by Reference Image 4)
  return (
    <div
      className="no-drag"
      style={{
        display: 'flex',
        alignItems: 'flex-end',
        gap: 2,
        height: '100%',
        flex: 1,
        minWidth: 0,
        overflowX: 'auto',
        paddingTop: 6,
      }}
    >
      {tabs.map((tab) => {
        const active = tab.id === activeTabId;
        const grp = tab.groupId ? groups.find((g) => g.id === tab.groupId) : null;

        return (
          <div
            key={tab.id}
            className="animate-tab"
            onClick={() => onSelect(tab.id)}
            onContextMenu={(e) => {
              e.preventDefault();
              onContextMenu(tab.id);
            }}
            onMouseEnter={() => handleMouseEnter(tab)}
            onMouseLeave={() => setHoveredId(null)}
            style={{
              position: 'relative',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              height: 32,
              minWidth: tab.pinned ? 38 : 132,
              maxWidth: tab.pinned ? 38 : 210,
              flex: tab.pinned ? '0 0 38px' : '1 1 160px',
              padding: tab.pinned ? '0 10px' : '0 10px 0 12px',
              borderTopLeftRadius: 9,
              borderTopRightRadius: 9,
              borderTop: active ? '1px solid var(--border-strong)' : '1px solid transparent',
              borderLeft: active ? '1px solid var(--border-strong)' : '1px solid transparent',
              borderRight: active ? '1px solid var(--border-strong)' : '1px solid var(--border-hairline)',
              borderBottom: active ? '1px solid transparent' : '1px solid transparent',
              background: active ? 'var(--bg-tab-active)' : hoveredId === tab.id ? 'var(--bg-surface-hover)' : 'transparent',
              color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
              cursor: 'pointer',
              transition: 'background 150ms ease, border-color 150ms ease, color 150ms ease',
            }}
          >
            {tab.isPrivate && <Glasses size={11} style={{ color: 'var(--accent-warm)', flexShrink: 0 }} />}
            {!tab.isPrivate && tab.favicon ? (
              <img
                src={tab.favicon}
                alt=""
                style={{ width: 14, height: 14, borderRadius: 3, flexShrink: 0, opacity: tab.isLoading ? 0.5 : 1 }}
              />
            ) : (
              !tab.isPrivate && (
                <div
                  style={{
                    width: 12,
                    height: 12,
                    borderRadius: 4,
                    border: '1px solid var(--border-strong)',
                    flexShrink: 0,
                    opacity: tab.isLoading ? 0.9 : 0.55,
                  }}
                />
              )
            )}

            {!tab.pinned && (
              <span
                style={{
                  fontSize: 12,
                  fontWeight: active ? 500 : 400,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  flex: 1,
                }}
              >
                {grp ? `[${grp.name}] ` : ''}
                {tab.title || 'New Tab'}
              </span>
            )}

            {tab.pinned && <Pin size={10} style={{ opacity: 0.6, position: 'absolute', right: 4, top: 4 }} />}

            {!tab.pinned && (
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
                  borderRadius: 5,
                  border: 'none',
                  background: 'transparent',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  opacity: active || hoveredId === tab.id ? 0.85 : 0,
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
  );
};

const VerticalTabRow: React.FC<{
  tab: TabInfo;
  active: boolean;
  onSelect: () => void;
  onClose: () => void;
  onContextMenu: () => void;
}> = ({ tab, active, onSelect, onClose, onContextMenu }) => (
  <div
    onClick={onSelect}
    onContextMenu={(e) => {
      e.preventDefault();
      onContextMenu();
    }}
    style={{
      display: 'flex',
      alignItems: 'center',
      gap: 8,
      padding: '7px 9px',
      borderRadius: 8,
      border: active ? '1px solid var(--border-strong)' : '1px solid transparent',
      background: active ? 'var(--bg-tab-active)' : 'transparent',
      color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
      cursor: 'pointer',
      fontSize: 12,
      transition: 'all 150ms ease',
    }}
  >
    {tab.isPrivate ? (
      <Glasses size={12} style={{ color: 'var(--accent-warm)', flexShrink: 0 }} />
    ) : tab.favicon ? (
      <img src={tab.favicon} alt="" style={{ width: 14, height: 14, borderRadius: 3, flexShrink: 0 }} />
    ) : (
      <div style={{ width: 12, height: 12, borderRadius: 3, border: '1px solid var(--border-strong)', flexShrink: 0 }} />
    )}
    <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
      {tab.title || 'New Tab'}
    </span>
    <button
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
      style={{
        background: 'transparent',
        border: 'none',
        color: 'var(--text-muted)',
        cursor: 'pointer',
        display: 'flex',
        padding: 2,
      }}
    >
      <X size={11} />
    </button>
  </div>
);
