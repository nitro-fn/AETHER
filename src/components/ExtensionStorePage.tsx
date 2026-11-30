import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  FolderOpen,
  Loader2,
  Package,
  Puzzle,
  RefreshCw,
  Search,
  Settings2,
  Store,
  UploadCloud,
} from 'lucide-react';
import { ExtensionInfo, ExtensionStoreCatalog, ExtensionStoreItem, WebStoreStatus } from '../types';

interface ExtensionStorePageProps {
  onOpenExtensions: () => void;
}

type StoreTab = 'catalog' | 'webstore';

const DASHBOARD_URL = 'https://chrome.google.com/webstore/devconsole';
const PUBLISH_DOCS_URL = 'https://developer.chrome.com/docs/webstore/publish';
const API_DOCS_URL = 'https://developer.chrome.com/docs/webstore/using-api';

function errorText(error: any): string {
  return error?.message || (typeof error === 'string' ? error : 'Unknown error');
}

function badgeStyle(): React.CSSProperties {
  return {
    fontSize: 10,
    fontWeight: 650,
    letterSpacing: 0.04,
    textTransform: 'uppercase',
    padding: '4px 8px',
    borderRadius: 999,
    border: '1px solid var(--border-hairline)',
    background: 'var(--bg-surface)',
    color: 'var(--text-muted)',
  };
}

function cardStyle(): React.CSSProperties {
  return {
    border: '1px solid var(--border-hairline)',
    borderRadius: 14,
    background: 'var(--bg-surface)',
    padding: 16,
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
    minWidth: 0,
  };
}

export const ExtensionStorePage: React.FC<ExtensionStorePageProps> = ({ onOpenExtensions }) => {
  const [tab, setTab] = useState<StoreTab>('catalog');
  const [catalog, setCatalog] = useState<ExtensionStoreCatalog | null>(null);
  const [installed, setInstalled] = useState<ExtensionInfo[]>([]);
  const [webstoreStatus, setWebstoreStatus] = useState<WebStoreStatus | null>(null);
  const [query, setQuery] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [form, setForm] = useState({
    publisherId: '',
    clientId: '',
    clientSecret: '',
    refreshToken: '',
  });
  const [itemIds, setItemIds] = useState<Record<string, string>>({});
  const [staged, setStaged] = useState(false);
  const [results, setResults] = useState<Record<string, { ok: boolean; text: string }>>({});

  const load = useCallback(async () => {
    if (!window.aether?.extensionStore) return;
    const [catalogResult, extensionsResult, webstoreResult] = await Promise.allSettled([
      window.aether.extensionStore.list(),
      window.aether.browser.getExtensions(),
      window.aether.webstore.status(),
    ]);
    if (catalogResult.status === 'fulfilled') setCatalog(catalogResult.value);
    if (extensionsResult.status === 'fulfilled') setInstalled(extensionsResult.value || []);
    if (webstoreResult.status === 'fulfilled') {
      const status = webstoreResult.value as WebStoreStatus;
      setWebstoreStatus(status);
      setForm((current) => ({
        publisherId: status.publisherId || current.publisherId,
        clientId: status.clientId || current.clientId,
        clientSecret: '',
        refreshToken: '',
      }));
      setItemIds(status.itemIds || {});
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const items = useMemo(() => {
    const list = catalog?.items || [];
    const needle = query.trim().toLowerCase();
    if (!needle) return list;
    return list.filter((item) =>
      [item.name, item.category, item.description, item.storeDescription, ...item.features]
        .join(' ')
        .toLowerCase()
        .includes(needle)
    );
  }, [catalog, query]);

  const categories = useMemo(() => {
    const values = new Set((catalog?.items || []).map((item) => item.category));
    return Array.from(values).sort();
  }, [catalog]);

  const isInstalled = (item: ExtensionStoreItem) =>
    installed.some((ext) => ext.name === item.name || ext.path.endsWith(`extensions/${item.id}`));

  const openExternal = async (url: string) => {
    try {
      await window.aether.extensionStore.openExternal(url);
    } catch (err) {
      setMessage(errorText(err));
    }
  };

  const install = async (item: ExtensionStoreItem) => {
    setBusyId(item.id);
    setMessage('');
    try {
      const result = await window.aether.extensionStore.install(item.id);
      setInstalled(result?.extensions || []);
      setMessage(`Installed ${item.name}.`);
    } catch (err) {
      setMessage(`Install failed: ${errorText(err)}`);
    } finally {
      setBusyId(null);
    }
  };

  const openSource = async (item: ExtensionStoreItem) => {
    try {
      await window.aether.extensionStore.openSource(item.id);
    } catch (err) {
      setMessage(errorText(err));
    }
  };

  const saveConfig = async () => {
    setSaving(true);
    setMessage('');
    try {
      const status = await window.aether.webstore.configure({ ...form, itemIds });
      setWebstoreStatus(status);
      setForm((current) => ({ ...current, clientSecret: '', refreshToken: '' }));
      setMessage(status.configured ? 'Chrome Web Store connector saved.' : 'Connector saved, but publisher ID, client ID, client secret, and refresh token are all required.');
    } catch (err) {
      setMessage(errorText(err));
    } finally {
      setSaving(false);
    }
  };

  const publish = async (item: ExtensionStoreItem) => {
    setBusyId(item.id);
    setMessage('');
    setResults((current) => ({ ...current, [item.id]: { ok: false, text: 'Uploading and publishing...' } }));
    try {
      const result = await window.aether.webstore.publish(item.id, {
        staged,
        skipReview: false,
        blockOnWarnings: false,
        deployPercentage: 100,
      });
      setResults((current) => ({
        ...current,
        [item.id]: {
          ok: true,
          text: `Uploaded ${result.upload?.crxVersion || 'package'} and submitted ${result.published?.state || 'item'} · ${result.listingUrl}`,
        },
      }));
    } catch (err) {
      setResults((current) => ({ ...current, [item.id]: { ok: false, text: errorText(err) } }));
    } finally {
      setBusyId(null);
    }
  };

  const fetchStatus = async (item: ExtensionStoreItem) => {
    setBusyId(item.id);
    setMessage('');
    try {
      const result = await window.aether.webstore.fetchStatus(item.id);
      setResults((current) => ({
        ...current,
        [item.id]: { ok: true, text: JSON.stringify(result.status) },
      }));
    } catch (err) {
      setResults((current) => ({ ...current, [item.id]: { ok: false, text: errorText(err) } }));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div
      className="animate-panel no-drag"
      style={{
        flex: 1,
        height: '100%',
        overflowY: 'auto',
        background: 'var(--bg-canvas)',
        color: 'var(--text-primary)',
        padding: '28px 34px 40px',
      }}
    >
      <div style={{ maxWidth: 1240, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 20 }}>
        <header style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 18 }}>
          <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: 12,
                display: 'grid',
                placeItems: 'center',
                border: '1px solid var(--border-hairline)',
                background: 'var(--bg-surface)',
              }}
            >
              <Store size={20} strokeWidth={1.5} />
            </div>
            <div>
              <h1 style={{ margin: 0, fontSize: 22, fontWeight: 600, letterSpacing: '-0.02em' }}>Aether Extension Store</h1>
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 4 }}>
                {catalog?.items.length || 0} first-party Manifest V3 extensions · Chrome Web Store API v2 connector
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            <button className="pill-btn" onClick={() => load()} title="Refresh catalog and connector status">
              <RefreshCw size={13} style={{ marginRight: 6 }} /> Refresh
            </button>
            <button className="pill-btn" onClick={onOpenExtensions}>
              <Puzzle size={13} style={{ marginRight: 6 }} /> Manage installed
            </button>
          </div>
        </header>

        <div style={{ display: 'flex', gap: 6, borderBottom: '1px solid var(--border-hairline)' }}>
          <button
            className={`pill-btn ${tab === 'catalog' ? 'active' : ''}`}
            onClick={() => setTab('catalog')}
            style={{ borderRadius: '10px 10px 0 0' }}
          >
            <Package size={13} style={{ marginRight: 6 }} /> Store
          </button>
          <button
            className={`pill-btn ${tab === 'webstore' ? 'active' : ''}`}
            onClick={() => setTab('webstore')}
            style={{ borderRadius: '10px 10px 0 0' }}
          >
            <UploadCloud size={13} style={{ marginRight: 6 }} /> Google connector
          </button>
        </div>

        {message && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '10px 12px',
              borderRadius: 10,
              border: '1px solid var(--border-hairline)',
              background: 'var(--bg-surface)',
              fontSize: 12.5,
              color: 'var(--text-muted)',
            }}
          >
            {message.toLowerCase().includes('failed') || message.toLowerCase().includes('error') ? (
              <AlertCircle size={14} />
            ) : (
              <CheckCircle2 size={14} />
            )}
            {message}
          </div>
        )}

        {tab === 'catalog' && (
          <>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '8px 10px',
                  borderRadius: 10,
                  border: '1px solid var(--border-hairline)',
                  background: 'var(--bg-surface)',
                  minWidth: 280,
                }}
              >
                <Search size={14} color="var(--text-muted)" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search Aether extensions"
                  style={{ border: 0, outline: 0, background: 'transparent', color: 'var(--text-primary)', width: '100%', fontSize: 12.5 }}
                />
              </label>
              {categories.map((category) => (
                <button key={category} className="pill-btn" onClick={() => setQuery(category)} style={badgeStyle()}>
                  {category}
                </button>
              ))}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(310px, 1fr))', gap: 14 }}>
              {items.map((item) => {
                const installedItem = isInstalled(item);
                const busy = busyId === item.id;
                return (
                  <article key={item.id} style={cardStyle()}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                      <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                        <div
                          style={{
                            width: 34,
                            height: 34,
                            borderRadius: 10,
                            display: 'grid',
                            placeItems: 'center',
                            border: '1px solid var(--border-hairline)',
                            background: 'var(--bg-canvas)',
                          }}
                        >
                          <Puzzle size={15} strokeWidth={1.4} />
                        </div>
                        <div>
                          <div style={{ fontSize: 13.5, fontWeight: 600 }}>{item.name}</div>
                          <div style={badgeStyle()}>{item.category}</div>
                        </div>
                      </div>
                      {installedItem && (
                        <span style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: 'var(--text-muted)' }}>
                          <CheckCircle2 size={12} /> Installed
                        </span>
                      )}
                    </div>

                    <div style={{ fontSize: 12.5, color: 'var(--text-muted)', lineHeight: 1.55 }}>{item.storeDescription}</div>

                    <ul style={{ margin: 0, paddingLeft: 16, display: 'grid', gap: 4, fontSize: 11.5, color: 'var(--text-muted)' }}>
                      {item.features.slice(0, 3).map((feature) => <li key={feature}>{feature}</li>)}
                    </ul>

                    <div style={{ fontSize: 10.5, color: 'var(--text-muted)', lineHeight: 1.5 }}>
                      <strong>Permissions:</strong> {item.permissions.length ? item.permissions.join(', ') : 'none'}
                    </div>

                    <div style={{ display: 'flex', gap: 8, marginTop: 'auto', flexWrap: 'wrap' }}>
                      <button
                        className="pill-btn"
                        onClick={() => install(item)}
                        disabled={installedItem || busy}
                        title={installedItem ? 'Already installed in this Aether session' : 'Load the bundled unpacked extension'}
                      >
                        {busy ? <Loader2 size={13} className="spin" /> : <Download size={13} style={{ marginRight: 6 }} />}
                        {installedItem ? 'Installed' : 'Install'}
                      </button>
                      <button className="pill-btn" onClick={() => openSource(item)}>
                        <FolderOpen size={13} style={{ marginRight: 6 }} /> Source
                      </button>
                      <button
                        className="pill-btn"
                        onClick={() => {
                          setTab('webstore');
                          setMessage(`Enter the Chrome Web Store item ID for ${item.name} to publish updates.`);
                        }}
                      >
                        <UploadCloud size={13} style={{ marginRight: 6 }} /> Publish
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        )}

        {tab === 'webstore' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(320px, 420px) minmax(0, 1fr)', gap: 16, alignItems: 'start' }}>
            <section style={{ ...cardStyle(), gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                <h2 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>Chrome Web Store connector</h2>
                <span style={badgeStyle()}>{webstoreStatus?.configured ? 'Connected' : 'Not connected'}</span>
              </div>

              <div style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.55 }}>
                API v2 uploads and publishes updates to existing items. Google does not allow the API to create the first listing; create each item once in the Developer Dashboard, then paste its item ID below.
              </div>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button className="pill-btn" onClick={() => openExternal(DASHBOARD_URL)}>
                  <ExternalLink size={13} style={{ marginRight: 6 }} /> Developer Dashboard
                </button>
                <button className="pill-btn" onClick={() => openExternal(PUBLISH_DOCS_URL)}>Publish guide</button>
                <button className="pill-btn" onClick={() => openExternal(API_DOCS_URL)}>API docs</button>
              </div>

              <div style={{ display: 'grid', gap: 9 }}>
                <Field label="Publisher ID" value={form.publisherId} onChange={(value) => setForm((s) => ({ ...s, publisherId: value }))} placeholder="1234567890123456789" />
                <Field label="OAuth client ID" value={form.clientId} onChange={(value) => setForm((s) => ({ ...s, clientId: value }))} placeholder="...apps.googleusercontent.com" />
                <Field
                  label={`Client secret${webstoreStatus?.clientSecretSet ? ' (saved — leave blank to keep)' : ''}`}
                  value={form.clientSecret}
                  onChange={(value) => setForm((s) => ({ ...s, clientSecret: value }))}
                  placeholder={webstoreStatus?.clientSecretSet ? '••••••••' : 'OAuth client secret'}
                  type="password"
                />
                <Field
                  label={`Refresh token${webstoreStatus?.refreshTokenSet ? ' (saved — leave blank to keep)' : ''}`}
                  value={form.refreshToken}
                  onChange={(value) => setForm((s) => ({ ...s, refreshToken: value }))}
                  placeholder={webstoreStatus?.refreshTokenSet ? '••••••••' : 'OAuth refresh token'}
                  type="password"
                />
              </div>

              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--text-muted)' }}>
                <input type="checkbox" checked={staged} onChange={(e) => setStaged(e.target.checked)} />
                Stage after review instead of publishing immediately
              </label>

              <button className="pill-btn" onClick={saveConfig} disabled={saving}>
                {saving ? <Loader2 size={13} className="spin" /> : <Settings2 size={13} style={{ marginRight: 6 }} />}
                Save connection
              </button>

              <div style={{ fontSize: 10.5, color: 'var(--text-muted)', lineHeight: 1.6 }}>
                Scope: <code>https://www.googleapis.com/auth/chromewebstore</code><br />
                Secrets are stored in the Aether user-data folder with OS encryption when available.
                {webstoreStatus && ` ${webstoreStatus.configuredItems}/${webstoreStatus.catalogItems} item IDs mapped.`}
              </div>
            </section>

            <section style={{ display: 'grid', gap: 12 }}>
              {(catalog?.items || []).map((item) => {
                const itemId = itemIds[item.id] || '';
                const busy = busyId === item.id;
                const result = results[item.id];
                return (
                  <article key={item.id} style={{ ...cardStyle(), gap: 10 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center' }}>
                      <div>
                        <div style={{ fontSize: 13.5, fontWeight: 600 }}>{item.name}</div>
                        <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{item.zipPath}</div>
                      </div>
                      <span style={badgeStyle()}>{itemId ? 'Item mapped' : 'Item ID needed'}</span>
                    </div>

                    <Field
                      label="Chrome Web Store item ID or listing URL"
                      value={itemId}
                      onChange={(value) => setItemIds((current) => ({ ...current, [item.id]: value }))}
                      placeholder="abcdefghijklmnopabcdefghijklmnop"
                    />

                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button className="pill-btn" onClick={() => publish(item)} disabled={busy || !itemId}>
                        {busy ? <Loader2 size={13} className="spin" /> : <UploadCloud size={13} style={{ marginRight: 6 }} />}
                        Upload & publish
                      </button>
                      <button className="pill-btn" onClick={() => fetchStatus(item)} disabled={busy || !itemId}>
                        Fetch status
                      </button>
                      {itemId.length === 32 && (
                        <button className="pill-btn" onClick={() => openExternal(`https://chromewebstore.google.com/detail/${itemId}`)}>
                          <ExternalLink size={13} style={{ marginRight: 6 }} /> Open listing
                        </button>
                      )}
                    </div>

                    {result && (
                      <div
                        style={{
                          fontSize: 11.5,
                          lineHeight: 1.55,
                          padding: 10,
                          borderRadius: 9,
                          border: '1px solid var(--border-hairline)',
                          background: 'var(--bg-canvas)',
                          color: result.ok ? 'var(--text-primary)' : 'var(--text-muted)',
                          wordBreak: 'break-word',
                        }}
                      >
                        {result.text}
                      </div>
                    )}
                  </article>
                );
              })}
            </section>
          </div>
        )}
      </div>
    </div>
  );
};

interface FieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  type?: string;
}

const Field: React.FC<FieldProps> = ({ label, value, onChange, placeholder, type = 'text' }) => (
  <label style={{ display: 'grid', gap: 5 }}>
    <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{label}</span>
    <input
      type={type}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      style={{
        width: '100%',
        padding: '8px 10px',
        borderRadius: 9,
        border: '1px solid var(--border-hairline)',
        background: 'var(--bg-canvas)',
        color: 'var(--text-primary)',
        outline: 'none',
        fontSize: 12,
        fontFamily: 'inherit',
      }}
    />
  </label>
);
