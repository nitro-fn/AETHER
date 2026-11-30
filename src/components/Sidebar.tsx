import React, { useState } from 'react';
import {
  Bookmark,
  BookOpen,
  Clock,
  Download,
  FolderHeart,
  Puzzle,
  Settings,
  Store,
  Trash2,
  ExternalLink,
} from 'lucide-react';
import {
  BookmarkItem,
  DownloadItem,
  ExtensionInfo,
  HistoryItem,
  ReadingListItem,
  SavedSiteItem,
} from '../types';

type SidebarSection = 'bookmarks' | 'history' | 'downloads' | 'reading' | 'saved' | 'extensions' | 'store';

interface SidebarProps {
  bookmarks: BookmarkItem[];
  history: HistoryItem[];
  downloads: DownloadItem[];
  readingList: ReadingListItem[];
  savedSites: SavedSiteItem[];
  extensions: ExtensionInfo[];
  onNavigate: (url: string) => void;
  onRemoveBookmark: (id: string) => void;
  onClearHistory: () => void;
  onRemoveReading: (id: string) => void;
  onRemoveSaved: (id: string) => void;
  onDownloadAction: (id: string, action: 'open' | 'folder' | 'cancel') => void;
  onOpenSettings: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  bookmarks,
  history,
  downloads,
  readingList,
  savedSites,
  extensions,
  onNavigate,
  onRemoveBookmark,
  onClearHistory,
  onRemoveReading,
  onRemoveSaved,
  onDownloadAction,
  onOpenSettings,
}) => {
  const [section, setSection] = useState<SidebarSection>('bookmarks');

  const navItems: Array<{ id: SidebarSection; label: string; icon: React.ReactNode }> = [
    { id: 'bookmarks', label: 'Bookmarks', icon: <Bookmark size={14} /> },
    { id: 'history', label: 'History', icon: <Clock size={14} /> },
    { id: 'downloads', label: 'Downloads', icon: <Download size={14} /> },
    { id: 'reading', label: 'Reading List', icon: <BookOpen size={14} /> },
    { id: 'saved', label: 'Saved Sites', icon: <FolderHeart size={14} /> },
    { id: 'extensions', label: 'Extensions', icon: <Puzzle size={14} /> },
    { id: 'store', label: 'Store', icon: <Store size={14} /> },
  ];

  return (
    <div
      className="animate-panel"
      style={{
        width: 280,
        height: '100%',
        borderRight: '1px solid var(--border-hairline)',
        background: 'var(--bg-chrome-glass)',
        backdropFilter: 'blur(26px)',
        display: 'flex',
        flexDirection: 'column',
        flexShrink: 0,
      }}
    >
      {/* Section Tabs */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 1fr)',
          gap: 4,
          padding: 10,
          borderBottom: '1px solid var(--border-hairline)',
        }}
      >
        {navItems.map((item) => (
          <button
            key={item.id}
            onClick={() => setSection(item.id)}
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 4,
              padding: '7px 4px',
              borderRadius: 8,
              border: section === item.id ? '1px solid var(--border-strong)' : '1px solid transparent',
              background: section === item.id ? 'var(--bg-tab-active)' : 'transparent',
              color: section === item.id ? 'var(--text-primary)' : 'var(--text-muted)',
              fontSize: 10.5,
              cursor: 'pointer',
              transition: 'all 150ms ease',
            }}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </div>

      {/* Content */}
      <div style={{ flex: 1, overflowY: 'auto', padding: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
        {section === 'bookmarks' && (
          <>
            {bookmarks.length === 0 && <EmptyNote text="No bookmarks yet. Click the bookmark icon in the address bar." />}
            {bookmarks.map((b) => (
              <SidebarItemRow
                key={b.id}
                title={b.title}
                subtitle={b.url}
                onClick={() => onNavigate(b.url)}
                onDelete={() => onRemoveBookmark(b.id)}
              />
            ))}
          </>
        )}

        {section === 'history' && (
          <>
            {history.length > 0 && (
              <button className="pill-btn" onClick={onClearHistory} style={{ alignSelf: 'flex-end', marginBottom: 4 }}>
                <Trash2 size={12} /> Clear History
              </button>
            )}
            {history.length === 0 && <EmptyNote text="Your browsing history is empty." />}
            {history.slice(0, 60).map((h) => (
              <SidebarItemRow
                key={h.id}
                title={h.title}
                subtitle={h.url}
                onClick={() => onNavigate(h.url)}
              />
            ))}
          </>
        )}

        {section === 'downloads' && (
          <>
            {downloads.length === 0 && <EmptyNote text="No active or recent downloads." />}
            {downloads.map((d) => (
              <div
                key={d.id}
                style={{
                  padding: 10,
                  borderRadius: 10,
                  border: '1px solid var(--border-hairline)',
                  background: 'var(--bg-surface)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div style={{ fontSize: 12, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {d.filename}
                </div>
                <div style={{ fontSize: 10.5, color: 'var(--text-muted)', display: 'flex', justifyContent: 'space-between' }}>
                  <span>{d.state}</span>
                  <span>
                    {Math.round(d.receivedBytes / 1024)} KB
                    {d.totalBytes ? ` / ${Math.round(d.totalBytes / 1024)} KB` : ''}
                  </span>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  {d.state === 'completed' && (
                    <button className="pill-btn" onClick={() => onDownloadAction(d.id, 'open')}>
                      <ExternalLink size={11} /> Open
                    </button>
                  )}
                  <button className="pill-btn" onClick={() => onDownloadAction(d.id, 'folder')}>
                    Folder
                  </button>
                </div>
              </div>
            ))}
          </>
        )}

        {section === 'reading' && (
          <>
            {readingList.length === 0 && <EmptyNote text="Save articles to your reading list for later." />}
            {readingList.map((r) => (
              <SidebarItemRow
                key={r.id}
                title={r.title}
                subtitle={r.url}
                onClick={() => onNavigate(r.url)}
                onDelete={() => onRemoveReading(r.id)}
              />
            ))}
          </>
        )}

        {section === 'saved' && (
          <>
            {savedSites.length === 0 && <EmptyNote text="No saved websites yet." />}
            {savedSites.map((s) => (
              <SidebarItemRow
                key={s.id}
                title={s.title}
                subtitle={s.url}
                onClick={() => onNavigate(s.url)}
                onDelete={() => onRemoveSaved(s.id)}
              />
            ))}
          </>
        )}

        {section === 'extensions' && (
          <>
            {extensions.length === 0 && <EmptyNote text="No unpacked Chromium extensions loaded." />}
            {extensions.map((ext) => (
              <div
                key={ext.id}
                style={{
                  padding: 10,
                  borderRadius: 10,
                  border: '1px solid var(--border-hairline)',
                  background: 'var(--bg-surface)',
                }}
              >
                <div style={{ fontSize: 12, fontWeight: 500 }}>{ext.name}</div>
                <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>v{ext.version}</div>
              </div>
            ))}
            <button className="pill-btn" onClick={() => onNavigate('aether://extensions')} style={{ marginTop: 6 }}>
              Manage Extensions
            </button>
          </>
        )}

        {section === 'store' && (
          <>
            <EmptyNote text="First-party Aether extensions with Chrome Web Store publishing." />
            <button className="pill-btn" onClick={() => onNavigate('aether://store')}>
              Open Extension Store
            </button>
          </>
        )}
      </div>

      {/* Footer Settings Link */}
      <div style={{ padding: 10, borderTop: '1px solid var(--border-hairline)' }}>
        <button
          onClick={onOpenSettings}
          style={{
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '8px 10px',
            borderRadius: 8,
            border: '1px solid var(--border-hairline)',
            background: 'var(--bg-surface)',
            color: 'var(--text-primary)',
            fontSize: 12,
            cursor: 'pointer',
          }}
        >
          <Settings size={14} />
          <span>Browser Settings</span>
        </button>
      </div>
    </div>
  );
};

const SidebarItemRow: React.FC<{
  title: string;
  subtitle: string;
  onClick: () => void;
  onDelete?: () => void;
}> = ({ title, subtitle, onClick, onDelete }) => (
  <div
    onClick={onClick}
    style={{
      display: 'flex',
      alignItems: 'center',
      gap: 8,
      padding: '8px 10px',
      borderRadius: 9,
      border: '1px solid var(--border-hairline)',
      background: 'var(--bg-surface)',
      cursor: 'pointer',
      transition: 'background 150ms ease',
    }}
  >
    <div style={{ flex: 1, minWidth: 0 }}>
      <div style={{ fontSize: 12, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {title || subtitle}
      </div>
      <div style={{ fontSize: 10.5, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {subtitle}
      </div>
    </div>
    {onDelete && (
      <button
        onClick={(e) => {
          e.stopPropagation();
          onDelete();
        }}
        style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 3 }}
      >
        <Trash2 size={12} />
      </button>
    )}
  </div>
);

const EmptyNote: React.FC<{ text: string }> = ({ text }) => (
  <div style={{ padding: 20, textAlign: 'center', fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5 }}>{text}</div>
);
