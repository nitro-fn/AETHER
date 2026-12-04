import React, { useEffect, useState } from 'react';
import {
  Cpu,
  Download,
  Eye,
  Globe,
  Info,
  Keyboard,
  KeyRound,
  Layout,
  Palette,
  Puzzle,
  RefreshCw,
  Search,
  Shield,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { BrowserSettings, DownloadItem, ExtensionInfo, PasswordEntry } from '../types';

type SettingsSection =
  | 'appearance'
  | 'transparency'
  | 'tabs'
  | 'search'
  | 'aether'
  | 'vpn'
  | 'privacy'
  | 'downloads'
  | 'extensions'
  | 'shortcuts'
  | 'performance'
  | 'default'
  | 'updates'
  | 'about';

interface SettingsPageProps {
  initialSection?: SettingsSection;
  settings: BrowserSettings;
  downloads: DownloadItem[];
  extensions: ExtensionInfo[];
  onUpdateSettings: (patch: Partial<BrowserSettings>) => void;
  onSetTransparency: (opts: { enabled: boolean; opacity: number; material: BrowserSettings['backdropMaterial'] }) => void;
  onDownloadAction: (id: string, action: 'open' | 'folder' | 'cancel') => void;
  onLoadExtension: () => void;
  onRemoveExtension: (id: string) => void;
}

type AIProviderSetting = 'aether' | 'auto' | 'gemini' | 'openai' | 'anthropic' | 'custom';

interface AIConfigView {
  provider: AIProviderSetting;
  model: string;
  apiKey: string;
  baseUrl: string;
  hasKey: boolean;
  apiKeyMasked: string;
}

interface AetherSearchConfigView {
  enabled: boolean;
  apiKey: string;
  cx: string;
  hasKey: boolean;
  apiKeyMasked: string;
}

interface ColorSwatch {
  label: string;
  value: string;
}

const THEME_COLOR_DEFAULTS: Record<BrowserSettings['theme'], { accent: string; background: string }> = {
  dark: { accent: '#D6CFC1', background: '#090A09' },
  light: { accent: '#343532', background: '#E8E7E2' },
};

const ACCENT_SWATCHES: ColorSwatch[] = [
  { label: 'Violet', value: '#C6B8FF' },
  { label: 'Blue', value: '#7FB3FF' },
  { label: 'Cyan', value: '#75E0D0' },
  { label: 'Green', value: '#8FE2A0' },
  { label: 'Gold', value: '#F2C879' },
  { label: 'Rose', value: '#FF9FB6' },
];

const BACKGROUND_SWATCHES: ColorSwatch[] = [
  { label: 'Carbon', value: '#090A09' },
  { label: 'Graphite', value: '#171817' },
  { label: 'Slate', value: '#101820' },
  { label: 'Midnight', value: '#0B1526' },
  { label: 'Titanium', value: '#E8E7E2' },
  { label: 'Paper', value: '#F3F0E9' },
];

const FIT_OPTIONS = [
  { value: 'cover', label: 'Cover' },
  { value: 'contain', label: 'Contain' },
  { value: 'stretch', label: 'Stretch' },
  { value: 'tile', label: 'Tile' },
];

const POSITION_OPTIONS = [
  { value: 'center', label: 'Center' },
  { value: 'top', label: 'Top' },
  { value: 'bottom', label: 'Bottom' },
  { value: 'left', label: 'Left' },
  { value: 'right', label: 'Right' },
];

export const SettingsPage: React.FC<SettingsPageProps> = ({
  initialSection = 'appearance',
  settings,
  downloads,
  extensions,
  onUpdateSettings,
  onSetTransparency,
  onDownloadAction,
  onLoadExtension,
  onRemoveExtension,
}) => {
  const [section, setSection] = useState<SettingsSection>(initialSection);
  const [capabilities, setCapabilities] = useState<any>(null);
  const [passwords, setPasswords] = useState<PasswordEntry[]>([]);
  const [newPw, setNewPw] = useState({ origin: '', username: '', password: '' });
  const [cacheNotice, setCacheNotice] = useState('');
  const [aiConfig, setAiConfig] = useState<AIConfigView>({
    provider: 'aether',
    model: 'aether-core-1',
    apiKey: '',
    baseUrl: '',
    hasKey: false,
    apiKeyMasked: '',
  });
  const [searchConfig, setSearchConfig] = useState<AetherSearchConfigView>({
    enabled: true,
    apiKey: '',
    cx: '',
    hasKey: false,
    apiKeyMasked: '',
  });
  const [aiNotice, setAiNotice] = useState('');
  const [searchNotice, setSearchNotice] = useState('');
  const [perfStatus, setPerfStatus] = useState<any>(null);
  const [perfBusy, setPerfBusy] = useState(false);
  const [perfNotice, setPerfNotice] = useState('');
  const [defaultStatus, setDefaultStatus] = useState<any>(null);
  const [defaultNotice, setDefaultNotice] = useState('');
  const [updateStatus, setUpdateStatus] = useState<any>(null);
  const [updateBusy, setUpdateBusy] = useState(false);
  const [updateNotice, setUpdateNotice] = useState('');

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  useEffect(() => {
    window.aether?.transparency.getCapabilities().then(setCapabilities);
    window.aether?.browser.getPasswords().then(setPasswords);
    window.aether?.ai?.getConfig?.().then((cfg: any) => {
      if (!cfg) return;
      setAiConfig({
        provider: cfg.provider || 'auto',
        model: cfg.model || 'auto',
        apiKey: '',
        baseUrl: cfg.baseUrl || '',
        hasKey: Boolean(cfg.hasKey),
        apiKeyMasked: cfg.apiKeyMasked || '',
      });
    });
    window.aether?.search?.config?.().then((cfg: any) => {
      if (!cfg) return;
      setSearchConfig({
        enabled: cfg.enabled !== false,
        apiKey: '',
        cx: cfg.cx || '',
        hasKey: Boolean(cfg.hasKey),
        apiKeyMasked: cfg.apiKeyMasked || '',
      });
    });
    window.aether?.performance?.status?.().then(setPerfStatus);
    window.aether?.defaultBrowser?.status?.().then(setDefaultStatus);
    window.aether?.update?.status?.().then(setUpdateStatus);
    const offUpdate = window.aether?.update?.onStateChange?.(setUpdateStatus);
    return () => offUpdate?.();
  }, []);

  const nav: Array<{ id: SettingsSection; label: string; icon: React.ReactNode }> = [
    { id: 'appearance', label: 'Appearance & Theme', icon: <Palette size={15} /> },
    { id: 'transparency', label: 'Transparency Mode', icon: <Eye size={15} /> },
    { id: 'tabs', label: 'Tab Customization', icon: <Layout size={15} /> },
    { id: 'search', label: 'Search & Homepage', icon: <Search size={15} /> },
    { id: 'aether', label: 'Attendent & Aether Search', icon: <Sparkles size={15} /> },
    { id: 'vpn', label: 'VPN & Proxy', icon: <Shield size={15} /> },
    { id: 'privacy', label: 'Privacy, Security & Passwords', icon: <Shield size={15} /> },
    { id: 'downloads', label: 'Downloads', icon: <Download size={15} /> },
    { id: 'extensions', label: 'Extensions', icon: <Puzzle size={15} /> },
    { id: 'shortcuts', label: 'Keyboard Shortcuts', icon: <Keyboard size={15} /> },
    { id: 'performance', label: 'Performance', icon: <Cpu size={15} /> },
    { id: 'default', label: 'Default Browser', icon: <Globe size={15} /> },
    { id: 'updates', label: 'Updates', icon: <RefreshCw size={15} /> },
    { id: 'about', label: 'Browser Information', icon: <Info size={15} /> },
  ];

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPw.origin || !newPw.username || !newPw.password) return;
    const list = await window.aether.browser.savePassword(newPw);
    setPasswords(list);
    setNewPw({ origin: '', username: '', password: '' });
  };

  const flashNotice = (setter: (value: string) => void, message: string) => {
    setter(message);
    setTimeout(() => setter(''), 2600);
  };

  const saveAIConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await window.aether.ai.setConfig({
      provider: aiConfig.provider,
      model: aiConfig.model.trim() || 'auto',
      apiKey: aiConfig.apiKey,
      baseUrl: aiConfig.baseUrl.trim(),
      keepKey: !aiConfig.apiKey && aiConfig.hasKey,
    });
    setAiConfig({
      provider: res.provider || aiConfig.provider,
      model: res.model || 'auto',
      apiKey: '',
      baseUrl: res.baseUrl || '',
      hasKey: Boolean(res.hasKey),
      apiKeyMasked: aiConfig.apiKey
        ? `${aiConfig.apiKey.slice(0, 4)}â€¢â€¢â€¢â€¢${aiConfig.apiKey.slice(-4)}`
        : aiConfig.apiKeyMasked,
    });
    flashNotice(
      setAiNotice,
      aiConfig.provider === 'aether' ? 'Aether Core is active locally. No API key required.' : 'External Attendent provider saved locally.'
    );
  };

  const saveSearchConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await window.aether.search.setConfig({
      enabled: searchConfig.enabled,
      cx: searchConfig.cx.trim(),
      apiKey: searchConfig.apiKey,
    });
    setSearchConfig({
      enabled: res.enabled,
      apiKey: '',
      cx: res.cx || '',
      hasKey: Boolean(res.hasKey),
      apiKeyMasked: searchConfig.apiKey
        ? `${searchConfig.apiKey.slice(0, 4)}â€¢â€¢â€¢â€¢${searchConfig.apiKey.slice(-4)}`
        : res.apiKeyMasked || '',
    });
    flashNotice(setSearchNotice, 'Aether Search credentials saved locally.');
  };

  const clearSearchKey = async () => {
    const res = await window.aether.search.setConfig({ apiKey: '', clearKey: true });
    setSearchConfig((prev) => ({
      ...prev,
      apiKey: '',
      hasKey: Boolean(res.hasKey),
      apiKeyMasked: '',
    }));
    flashNotice(setSearchNotice, 'Aether Search API key removed.');
  };

  const runOptimizer = async (restore: boolean) => {
    setPerfBusy(true);
    try {
      const res = restore
        ? await window.aether.performance.restore()
        : await window.aether.performance.optimize();
      setPerfStatus(res?.status || (await window.aether.performance.status()));
      setPerfNotice(restore ? 'Standard profile restored. Restartingâ€¦' : 'Low-overhead profile applied. Restartingâ€¦');
    } catch (err) {
      setPerfNotice(String(err));
      setPerfBusy(false);
    }
  };

  const makeDefaultBrowser = async () => {
    try {
      const res = await window.aether.defaultBrowser.set();
      setDefaultStatus(res?.status || (await window.aether.defaultBrowser.status()));
      flashNotice(setDefaultNotice, res?.status?.isDefault ? 'Aether is your default browser.' : 'Windows Settings opened â€” choose Aether as default.');
    } catch (err) {
      flashNotice(setDefaultNotice, String(err));
    }
  };

  const runUpdateCheck = async () => {
    setUpdateBusy(true);
    try {
      const status = await window.aether.update.check();
      setUpdateStatus(status);
      if (status?.error) flashNotice(setUpdateNotice, status.error);
      else if (status?.state === 'available') flashNotice(setUpdateNotice, `AETHER ${status.update.version} is available.`);
      else if (status?.state === 'skipped') flashNotice(setUpdateNotice, `Version ${status.skippedVersion} skipped.`);
      else flashNotice(setUpdateNotice, 'AETHER is up to date.');
    } catch (err) {
      flashNotice(setUpdateNotice, String(err));
    } finally {
      setUpdateBusy(false);
    }
  };

  const runUpdateDownload = async () => {
    setUpdateBusy(true);
    try {
      const status = await window.aether.update.download();
      setUpdateStatus(status);
      flashNotice(setUpdateNotice, status?.state === 'downloaded' ? 'Installer downloaded and verified.' : status?.error || 'Download finished.');
    } catch (err) {
      flashNotice(setUpdateNotice, String(err));
    } finally {
      setUpdateBusy(false);
    }
  };

  const runUpdateInstall = async () => {
    setUpdateBusy(true);
    try {
      const status = await window.aether.update.install();
      setUpdateStatus(status);
      flashNotice(setUpdateNotice, status?.canInstall ? 'Preparing silent updateâ€¦ AETHER will restart.' : 'Verified installer opened in its folder.');
    } catch (err) {
      flashNotice(setUpdateNotice, String(err));
    } finally {
      setUpdateBusy(false);
    }
  };

  const updateToggle = async (key: 'autoCheck' | 'autoDownload', enabled: boolean) => {
    try {
      const status = key === 'autoCheck'
        ? await window.aether.update.setAutoCheck(enabled)
        : await window.aether.update.setAutoDownload(enabled);
      setUpdateStatus(status);
    } catch (err) {
      flashNotice(setUpdateNotice, String(err));
    }
  };

  const skipUpdateVersion = async () => {
    const status = await window.aether.update.skip();
    setUpdateStatus(status);
    flashNotice(setUpdateNotice, `Version ${status?.skippedVersion || ''} skipped.`);
  };

  const discardUpdateFile = async () => {
    const status = await window.aether.update.discard();
    setUpdateStatus(status);
    flashNotice(setUpdateNotice, 'Staged installer removed.');
  };

  const openReleaseNotes = () => {
    const tag = updateStatus?.update?.tag;
    if (tag) window.aether.tabs.create({ url: `https://github.com/nitro-fn/AETHER/releases/tag/${encodeURIComponent(tag)}` });
  };

  const localEngine = aiConfig.provider === 'aether' || (aiConfig.provider === 'auto' && !aiConfig.hasKey);

  const formatBytes = (bytes: number | null) => {
    if (!bytes || bytes <= 0) return 'size unknown';
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  };

  const updateTitle = updateStatus?.state === 'available'
    ? `AETHER ${updateStatus.update?.version} is available`
    : updateStatus?.state === 'downloaded'
      ? `AETHER ${updateStatus.stagedVersion} is ready to install`
      : updateStatus?.state === 'skipped'
        ? `Version ${updateStatus.skippedVersion} skipped`
        : updateStatus?.state === 'checking'
          ? 'Checking GitHub Releasesâ€¦'
          : updateStatus?.state === 'downloading'
            ? 'Downloading verified installerâ€¦'
            : updateStatus?.state === 'error'
              ? 'Update check failed'
              : 'AETHER is up to date';

  return (
    <div style={{ flex: 1, height: '100%', display: 'flex', overflow: 'hidden' }}>
      {/* Left Settings Nav */}
      <div
        style={{
          width: 250,
          borderRight: '1px solid var(--border-hairline)',
          padding: 18,
          display: 'flex',
          flexDirection: 'column',
          gap: 4,
          overflowY: 'auto',
        }}
      >
        <div style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.14em', color: 'var(--text-muted)', marginBottom: 10, paddingLeft: 8 }}>
          SETTINGS
        </div>
        {nav.map((item) => (
          <button
            key={item.id}
            onClick={() => setSection(item.id)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              padding: '9px 12px',
              borderRadius: 9,
              border: section === item.id ? '1px solid var(--border-strong)' : '1px solid transparent',
              background: section === item.id ? 'var(--bg-tab-active)' : 'transparent',
              color: section === item.id ? 'var(--text-primary)' : 'var(--text-secondary)',
              fontSize: 12.5,
              cursor: 'pointer',
              textAlign: 'left',
              transition: 'all 150ms ease',
            }}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </div>

      {/* Settings Content */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '32px 44px', maxWidth: 820 }}>
        {section === 'appearance' && (
          <SectionBlock title="Appearance & Industrial Theme" subtitle="Carbon dark, titanium light, and custom accent/canvas colors.">
            <SettingRow label="Color Theme" description="Switch smoothly between Carbon Dark and Titanium Light.">
              <div style={{ display: 'flex', gap: 8 }}>
                {(['dark', 'light'] as const).map((t) => (
                  <button
                    key={t}
                    className="pill-btn"
                    onClick={() => onUpdateSettings({ theme: t })}
                    style={{
                      background: settings.theme === t ? 'var(--text-primary)' : 'var(--bg-surface)',
                      color: settings.theme === t ? 'var(--pure-black)' : 'var(--text-primary)',
                      textTransform: 'capitalize',
                    }}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </SettingRow>

            <ColorSettingRow
              label="Accent Color"
              description="Colors active tabs, secure indicators, bookmarks, badges, and highlights."
              value={settings.accentColor}
              fallback={THEME_COLOR_DEFAULTS[settings.theme].accent}
              swatches={ACCENT_SWATCHES}
              onChange={(accentColor) => onUpdateSettings({ accentColor })}
            />

            <ColorSettingRow
              label="Background Color"
              description="Sets the browser canvas and derives readable chrome, surface, and text tokens from it."
              value={settings.backgroundColor}
              fallback={THEME_COLOR_DEFAULTS[settings.theme].background}
              swatches={BACKGROUND_SWATCHES}
              onChange={(backgroundColor) => onUpdateSettings({ backgroundColor })}
            />

            <BackgroundPickerRow
              label="Custom Browser Background"
              description="Layer your own image behind the entire browser. Images stay on this device and persist in the browser profile."
              value={settings.backgroundImage}
              fit={settings.backgroundImageFit}
              position={settings.backgroundImagePosition}
              opacity={settings.backgroundImageOpacity}
              blur={settings.backgroundImageBlur}
              onChange={(backgroundImage) => onUpdateSettings({ backgroundImage })}
              onFitChange={(backgroundImageFit) =>
                onUpdateSettings({ backgroundImageFit: backgroundImageFit as BrowserSettings['backgroundImageFit'] })
              }
              onPositionChange={(backgroundImagePosition) =>
                onUpdateSettings({
                  backgroundImagePosition: backgroundImagePosition as BrowserSettings['backgroundImagePosition'],
                })
              }
              onOpacityChange={(backgroundImageOpacity) => onUpdateSettings({ backgroundImageOpacity })}
              onBlurChange={(backgroundImageBlur) => onUpdateSettings({ backgroundImageBlur })}
            />

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                className="pill-btn"
                onClick={() => onUpdateSettings({ accentColor: '', backgroundColor: '' })}
                title="Return both colors to the current theme defaults"
              >
                Reset theme colors
              </button>
            </div>
          </SectionBlock>
        )}

        {section === 'transparency' && (
          <SectionBlock
            title="Transparency Mode"
            subtitle="True OS-level window translucency powered by Windows DWM composition and layered window alpha."
          >
            <SettingRow label="Enable Transparency Mode" description="Makes the entire browser window translucent over your desktop.">
              <Toggle
                checked={settings.transparencyEnabled}
                onChange={(v) =>
                  onSetTransparency({
                    enabled: v,
                    opacity: settings.windowOpacity,
                    material: settings.backdropMaterial,
                  })
                }
              />
            </SettingRow>

            <SettingRow
              label={`Window Opacity (${Math.round(settings.windowOpacity * 100)}%)`}
              description="Adjust translucency from 40% frosted glass to 100% opaque."
            >
              <input
                type="range"
                min={0.4}
                max={1}
                step={0.02}
                value={settings.windowOpacity}
                onChange={(e) =>
                  onSetTransparency({
                    enabled: settings.transparencyEnabled,
                    opacity: parseFloat(e.target.value),
                    material: settings.backdropMaterial,
                  })
                }
                style={{ width: 180, accentColor: 'var(--titanium-white)' }}
              />
            </SettingRow>

            <SettingRow label="Windows DWM Material" description="Native Windows 11 backdrop blur engine.">
              <select
                value={settings.backdropMaterial}
                onChange={(e) =>
                  onSetTransparency({
                    enabled: settings.transparencyEnabled,
                    opacity: settings.windowOpacity,
                    material: e.target.value as BrowserSettings['backdropMaterial'],
                  })
                }
                style={selectStyle}
              >
                <option value="acrylic">Acrylic (Deep Frosted Blur)</option>
                <option value="mica">Mica (Wallpaper Tint)</option>
                <option value="tabbed">Tabbed (Subtle Alt Mica)</option>
                <option value="none">None (Pure Alpha)</option>
              </select>
            </SettingRow>

            {capabilities && (
              <div
                style={{
                  marginTop: 12,
                  padding: 14,
                  borderRadius: 12,
                  border: '1px solid var(--border-hairline)',
                  background: 'var(--bg-surface)',
                  fontSize: 12,
                  color: 'var(--text-secondary)',
                  lineHeight: 1.6,
                }}
              >
                <strong>System Composition Diagnostics:</strong> OS {capabilities.platform} (Build {capabilities.osBuild}) Â·
                Native Window Opacity: {capabilities.supportsNativeOpacity ? 'Supported' : 'Unavailable'} Â·
                DWM Backdrop Blur: {capabilities.supportsBackgroundMaterial ? 'Supported' : 'Windows 11 22H2+ required for Acrylic/Mica'}
              </div>
            )}
          </SectionBlock>
        )}

        {section === 'tabs' && (
          <div className="animate-panel" style={{ display: 'flex', flexDirection: 'column', gap: 26 }}>
            <SectionBlock title="Tab Layout & Structure" subtitle="Shape the rail, sizing, density, and motion of every tab.">
              <SettingRow label="Vertical Tab Mode" description="Display tabs in a sleek left rail instead of the top bar.">
                <Toggle checked={settings.verticalTabs} onChange={(v) => onUpdateSettings({ verticalTabs: v })} />
              </SettingRow>

              <SelectSettingRow
                label="Tab Shape"
                description="Choose flat edges, softened corners, rounded chrome, or full pill tabs."
                value={settings.tabShape}
                options={[
                  { value: 'flat', label: 'Flat' },
                  { value: 'soft', label: 'Soft' },
                  { value: 'rounded', label: 'Rounded' },
                  { value: 'pill', label: 'Pill' },
                ]}
                onChange={(tabShape) => onUpdateSettings({ tabShape: tabShape as BrowserSettings['tabShape'] })}
              />

              <RangeSettingRow
                label={`Tab Width (${settings.tabWidth}px)`}
                description="Preferred width for each horizontal tab."
                value={settings.tabWidth}
                min={60}
                max={320}
                step={2}
                onChange={(tabWidth) => onUpdateSettings({ tabWidth })}
              />

              <RangeSettingRow
                label={`Minimum Tab Width (${settings.tabMinWidth}px)`}
                description="Tabs never shrink below this width in a crowded strip."
                value={settings.tabMinWidth}
                min={36}
                max={240}
                step={2}
                onChange={(tabMinWidth) => onUpdateSettings({ tabMinWidth })}
              />

              <RangeSettingRow
                label={`Maximum Tab Width (${settings.tabMaxWidth}px)`}
                description="Upper bound for expanded tabs on wide windows."
                value={settings.tabMaxWidth}
                min={80}
                max={480}
                step={5}
                onChange={(tabMaxWidth) => onUpdateSettings({ tabMaxWidth })}
              />

              <RangeSettingRow
                label={`Tab Height (${settings.tabHeight}px)`}
                description="Vertical thickness of the tab strip."
                value={settings.tabHeight}
                min={24}
                max={56}
                step={1}
                onChange={(tabHeight) => onUpdateSettings({ tabHeight })}
              />

              <RangeSettingRow
                label={`Tab Spacing (${settings.tabSpacing}px)`}
                description="Gap between neighboring tabs."
                value={settings.tabSpacing}
                min={0}
                max={18}
                step={1}
                onChange={(tabSpacing) => onUpdateSettings({ tabSpacing })}
              />

              <RangeSettingRow
                label={`Corner Radius (${settings.tabRadius}px)`}
                description="Applied with Rounded or Soft shape; Pill uses a full curve."
                value={settings.tabRadius}
                min={0}
                max={24}
                step={1}
                onChange={(tabRadius) => onUpdateSettings({ tabRadius })}
              />

              <SettingRow label="Compact Density" description="Use tighter internal spacing across browser chrome.">
                <Toggle checked={settings.compactMode} onChange={(v) => onUpdateSettings({ compactMode: v })} />
              </SettingRow>
            </SectionBlock>

            <SectionBlock title="Tab Material & Background" subtitle="Solid colors, frosted glass, gradients, or your own tab images.">
              <SelectSettingRow
                label="Tab Material"
                description="How active and inactive tabs get their surface."
                value={settings.tabBackgroundMode}
                options={[
                  { value: 'theme', label: 'Theme Default' },
                  { value: 'solid', label: 'Solid Color' },
                  { value: 'glass', label: 'Frosted Glass' },
                  { value: 'gradient', label: 'Gradient' },
                  { value: 'image', label: 'Custom Image' },
                ]}
                onChange={(tabBackgroundMode) =>
                  onUpdateSettings({ tabBackgroundMode: tabBackgroundMode as BrowserSettings['tabBackgroundMode'] })
                }
              />

              <ColorSettingRow
                label="Tab Surface Color"
                description="Base color for solid, glass, and gradient tab materials."
                value={settings.tabBackgroundColor}
                fallback="#D6CFC1"
                swatches={ACCENT_SWATCHES}
                onChange={(tabBackgroundColor) => onUpdateSettings({ tabBackgroundColor })}
              />

              <RangeSettingRow
                label={`Surface Opacity (${Math.round(settings.tabBackgroundOpacity * 100)}%)`}
                description="Strength of the active tab surface."
                value={settings.tabBackgroundOpacity}
                min={0.05}
                max={1}
                step={0.01}
                onChange={(tabBackgroundOpacity) => onUpdateSettings({ tabBackgroundOpacity })}
              />

              <BackgroundPickerRow
                label="Custom Tab Background"
                description="Apply your own image to each tab face when Custom Image material is selected."
                value={settings.tabBackgroundImage}
                fit={settings.tabBackgroundFit}
                position={settings.tabBackgroundPosition}
                opacity={settings.tabBackgroundOpacity}
                blur={settings.tabBackgroundBlur}
                onChange={(tabBackgroundImage) => onUpdateSettings({ tabBackgroundImage })}
                onFitChange={(tabBackgroundFit) =>
                  onUpdateSettings({ tabBackgroundFit: tabBackgroundFit as BrowserSettings['tabBackgroundFit'] })
                }
                onPositionChange={(tabBackgroundPosition) =>
                  onUpdateSettings({
                    tabBackgroundPosition: tabBackgroundPosition as BrowserSettings['tabBackgroundPosition'],
                  })
                }
                onOpacityChange={(tabBackgroundOpacity) => onUpdateSettings({ tabBackgroundOpacity })}
                onBlurChange={(tabBackgroundBlur) => onUpdateSettings({ tabBackgroundBlur })}
              />

              <RangeSettingRow
                label={`Glass Blur (${settings.tabBackgroundBlur}px)`}
                description="Backdrop blur used by frosted glass tabs."
                value={settings.tabBackgroundBlur}
                min={0}
                max={30}
                step={1}
                onChange={(tabBackgroundBlur) => onUpdateSettings({ tabBackgroundBlur })}
              />

              <RangeSettingRow
                label={`Image Brightness (${settings.tabBackgroundBrightness.toFixed(2)}x)`}
                description="Adjust custom tab imagery without changing the source file."
                value={settings.tabBackgroundBrightness}
                min={0.4}
                max={1.6}
                step={0.02}
                onChange={(tabBackgroundBrightness) => onUpdateSettings({ tabBackgroundBrightness })}
              />

              <RangeSettingRow
                label={`Inactive Tab Opacity (${Math.round(settings.tabInactiveOpacity * 100)}%)`}
                description="Dim tabs that are not currently active."
                value={settings.tabInactiveOpacity}
                min={0.3}
                max={1}
                step={0.02}
                onChange={(tabInactiveOpacity) => onUpdateSettings({ tabInactiveOpacity })}
              />

              <RangeSettingRow
                label={`Border Width (${settings.tabBorderWidth}px)`}
                description="Hairline width around active tabs."
                value={settings.tabBorderWidth}
                min={0}
                max={4}
                step={0.5}
                onChange={(tabBorderWidth) => onUpdateSettings({ tabBorderWidth })}
              />

              <ColorSettingRow
                label="Border Color"
                description="Overrides the theme border color on active tabs."
                value={settings.tabBorderColor}
                fallback="#777873"
                swatches={ACCENT_SWATCHES}
                onChange={(tabBorderColor) => onUpdateSettings({ tabBorderColor })}
              />

              <RangeSettingRow
                label={`Tab Shadow (${settings.tabShadow}px)`}
                description="Depth of the active tab shadow."
                value={settings.tabShadow}
                min={0}
                max={32}
                step={1}
                onChange={(tabShadow) => onUpdateSettings({ tabShadow })}
              />

              <SelectSettingRow
                label="Active Indicator"
                description="Mark the selected tab with a line, glow, or full border."
                value={settings.tabIndicator}
                options={[
                  { value: 'none', label: 'None' },
                  { value: 'underline', label: 'Underline' },
                  { value: 'top', label: 'Top Line' },
                  { value: 'glow', label: 'Accent Glow' },
                  { value: 'border', label: 'Full Border' },
                ]}
                onChange={(tabIndicator) => onUpdateSettings({ tabIndicator: tabIndicator as BrowserSettings['tabIndicator'] })}
              />

              <SelectSettingRow
                label="Hover Effect"
                description="Motion applied when the pointer enters a tab."
                value={settings.tabHoverEffect}
                options={[
                  { value: 'fade', label: 'Fade' },
                  { value: 'lift', label: 'Lift' },
                  { value: 'glow', label: 'Glow' },
                  { value: 'slide', label: 'Slide' },
                ]}
                onChange={(tabHoverEffect) =>
                  onUpdateSettings({ tabHoverEffect: tabHoverEffect as BrowserSettings['tabHoverEffect'] })
                }
              />

              <SelectSettingRow
                label="Animation Speed"
                description="Controls tab entrance, hover, and color transitions."
                value={settings.tabAnimation}
                options={[
                  { value: 'instant', label: 'Instant' },
                  { value: 'snap', label: 'Snap' },
                  { value: 'smooth', label: 'Smooth' },
                  { value: 'elastic', label: 'Elastic' },
                ]}
                onChange={(tabAnimation) => onUpdateSettings({ tabAnimation: tabAnimation as BrowserSettings['tabAnimation'] })}
              />
            </SectionBlock>

            <SectionBlock title="Tab Typography & Content" subtitle="Control what appears inside each tab and how it reads.">
              <TextSettingRow
                label="Tab Font Family"
                description="CSS font stack for tab titles, for example Segoe UI or JetBrains Mono."
                value={settings.tabFontFamily}
                placeholder="Theme default"
                onChange={(tabFontFamily) => onUpdateSettings({ tabFontFamily })}
              />

              <RangeSettingRow
                label={`Font Size (${settings.tabFontSize}px)`}
                description="Tab title size."
                value={settings.tabFontSize}
                min={9}
                max={20}
                step={0.5}
                onChange={(tabFontSize) => onUpdateSettings({ tabFontSize })}
              />

              <RangeSettingRow
                label={`Font Weight (${settings.tabFontWeight})`}
                description="From light 300 to bold 800."
                value={settings.tabFontWeight}
                min={300}
                max={800}
                step={50}
                onChange={(tabFontWeight) => onUpdateSettings({ tabFontWeight })}
              />

              <SelectSettingRow
                label="Font Style"
                description="Normal or italic tab labels."
                value={settings.tabFontStyle}
                options={[
                  { value: 'normal', label: 'Normal' },
                  { value: 'italic', label: 'Italic' },
                ]}
                onChange={(tabFontStyle) => onUpdateSettings({ tabFontStyle: tabFontStyle as BrowserSettings['tabFontStyle'] })}
              />

              <SelectSettingRow
                label="Title Case"
                description="Transform the displayed tab title without changing the page."
                value={settings.tabTextTransform}
                options={[
                  { value: 'none', label: 'As Written' },
                  { value: 'uppercase', label: 'UPPERCASE' },
                  { value: 'lowercase', label: 'lowercase' },
                  { value: 'capitalize', label: 'Capitalize' },
                ]}
                onChange={(tabTextTransform) =>
                  onUpdateSettings({ tabTextTransform: tabTextTransform as BrowserSettings['tabTextTransform'] })
                }
              />

              <RangeSettingRow
                label={`Letter Spacing (${settings.tabLetterSpacing}px)`}
                description="Expand or tighten tab title spacing."
                value={settings.tabLetterSpacing}
                min={-1}
                max={3}
                step={0.1}
                onChange={(tabLetterSpacing) => onUpdateSettings({ tabLetterSpacing })}
              />

              <ColorSettingRow
                label="Tab Text Color"
                description="Override the theme text color for tab labels."
                value={settings.tabTextColor}
                fallback="#E8E7E2"
                swatches={ACCENT_SWATCHES}
                onChange={(tabTextColor) => onUpdateSettings({ tabTextColor })}
              />

              <RangeSettingRow
                label={`Favicon Size (${settings.tabFaviconSize}px)`}
                description="Size of site icons inside tabs."
                value={settings.tabFaviconSize}
                min={8}
                max={24}
                step={1}
                onChange={(tabFaviconSize) => onUpdateSettings({ tabFaviconSize })}
              />

              <SettingRow label="Show Favicons" description="Display site icons on tabs.">
                <Toggle checked={settings.tabShowFavicon} onChange={(v) => onUpdateSettings({ tabShowFavicon: v })} />
              </SettingRow>

              <SettingRow label="Show Tab Titles" description="Hide titles for icon-only minimal tabs.">
                <Toggle checked={settings.tabShowTitle} onChange={(v) => onUpdateSettings({ tabShowTitle: v })} />
              </SettingRow>

              <SettingRow label="Show Close Buttons" description="Render the close control on each tab.">
                <Toggle checked={settings.tabShowCloseButton} onChange={(v) => onUpdateSettings({ tabShowCloseButton: v })} />
              </SettingRow>

              <SettingRow label="Close Button On Hover Only" description="Keep inactive tabs clean until hovered.">
                <Toggle checked={settings.tabCloseOnHover} onChange={(v) => onUpdateSettings({ tabCloseOnHover: v })} />
              </SettingRow>

              <SettingRow label="Show Group Labels" description="Prefix grouped tabs with their group name.">
                <Toggle checked={settings.tabShowGroupLabels} onChange={(v) => onUpdateSettings({ tabShowGroupLabels: v })} />
              </SettingRow>

              <SettingRow label="Show Secure Site Icon" description="Add a lock glyph to HTTPS tabs.">
                <Toggle checked={settings.tabShowSecureIcon} onChange={(v) => onUpdateSettings({ tabShowSecureIcon: v })} />
              </SettingRow>
            </SectionBlock>

            <SectionBlock title="Tab Strip & Hover Previews" subtitle="The rail behind your tabs and the live thumbnail popover.">
              <SelectSettingRow
                label="Tab Strip Background"
                description="Give the strip its own solid color, gradient, or image."
                value={settings.tabStripBackgroundMode}
                options={[
                  { value: 'theme', label: 'Theme Default' },
                  { value: 'solid', label: 'Solid Color' },
                  { value: 'gradient', label: 'Gradient' },
                  { value: 'image', label: 'Custom Image' },
                ]}
                onChange={(tabStripBackgroundMode) =>
                  onUpdateSettings({ tabStripBackgroundMode: tabStripBackgroundMode as BrowserSettings['tabStripBackgroundMode'] })
                }
              />

              <ColorSettingRow
                label="Tab Strip Color"
                description="Base color for solid and gradient strip backgrounds."
                value={settings.tabStripBackgroundColor}
                fallback="#171817"
                swatches={BACKGROUND_SWATCHES}
                onChange={(tabStripBackgroundColor) => onUpdateSettings({ tabStripBackgroundColor })}
              />

              <BackgroundPickerRow
                label="Custom Tab Strip Image"
                description="Layer your own artwork behind the tab strip."
                value={settings.tabStripBackgroundImage}
                fit={settings.tabBackgroundFit}
                position={settings.tabBackgroundPosition}
                opacity={settings.tabStripBackgroundOpacity}
                blur={settings.tabStripBlur}
                onChange={(tabStripBackgroundImage) => onUpdateSettings({ tabStripBackgroundImage })}
                onFitChange={(tabBackgroundFit) =>
                  onUpdateSettings({ tabBackgroundFit: tabBackgroundFit as BrowserSettings['tabBackgroundFit'] })
                }
                onPositionChange={(tabBackgroundPosition) =>
                  onUpdateSettings({
                    tabBackgroundPosition: tabBackgroundPosition as BrowserSettings['tabBackgroundPosition'],
                  })
                }
                onOpacityChange={(tabStripBackgroundOpacity) => onUpdateSettings({ tabStripBackgroundOpacity })}
                onBlurChange={(tabStripBlur) => onUpdateSettings({ tabStripBlur })}
              />

              <RangeSettingRow
                label={`Strip Blur (${settings.tabStripBlur}px)`}
                description="Backdrop blur behind the custom strip image."
                value={settings.tabStripBlur}
                min={0}
                max={40}
                step={1}
                onChange={(tabStripBlur) => onUpdateSettings({ tabStripBlur })}
              />

              <SettingRow label="Capture Tab Previews" description="Generate live Chromium page thumbnails for tabs.">
                <Toggle checked={settings.showTabPreviews} onChange={(v) => onUpdateSettings({ showTabPreviews: v })} />
              </SettingRow>

              <RangeSettingRow
                label={`Preview Width (${settings.tabPreviewWidth}px)`}
                description="Width of the hover thumbnail card."
                value={settings.tabPreviewWidth}
                min={140}
                max={420}
                step={10}
                onChange={(tabPreviewWidth) => onUpdateSettings({ tabPreviewWidth })}
              />

              <RangeSettingRow
                label={`Preview Height (${settings.tabPreviewHeight}px)`}
                description="Height of the hover thumbnail image."
                value={settings.tabPreviewHeight}
                min={90}
                max={300}
                step={10}
                onChange={(tabPreviewHeight) => onUpdateSettings({ tabPreviewHeight })}
              />

              <RangeSettingRow
                label={`Preview Delay (${settings.tabPreviewDelay}ms)`}
                description="Hover time before the preview appears."
                value={settings.tabPreviewDelay}
                min={0}
                max={1500}
                step={20}
                onChange={(tabPreviewDelay) => onUpdateSettings({ tabPreviewDelay })}
              />

              <RangeSettingRow
                label={`Preview Opacity (${Math.round(settings.tabPreviewOpacity * 100)}%)`}
                description="Opacity of the captured page thumbnail."
                value={settings.tabPreviewOpacity}
                min={0.2}
                max={1}
                step={0.02}
                onChange={(tabPreviewOpacity) => onUpdateSettings({ tabPreviewOpacity })}
              />
            </SectionBlock>

            <SectionBlock title="Vertical Rail" subtitle="Tune the left-side rail when Vertical Tab Mode is enabled.">
              <RangeSettingRow
                label={`Rail Width (${settings.verticalTabWidth}px)`}
                description="Overall width of the vertical tab rail."
                value={settings.verticalTabWidth}
                min={160}
                max={360}
                step={4}
                onChange={(verticalTabWidth) => onUpdateSettings({ verticalTabWidth })}
              />

              <RangeSettingRow
                label={`Rail Tab Height (${settings.verticalTabHeight}px)`}
                description="Height of each row in the vertical rail."
                value={settings.verticalTabHeight}
                min={24}
                max={64}
                step={1}
                onChange={(verticalTabHeight) => onUpdateSettings({ verticalTabHeight })}
              />

              <RangeSettingRow
                label={`Rail Gap (${settings.verticalTabGap}px)`}
                description="Space between vertical tab rows."
                value={settings.verticalTabGap}
                min={0}
                max={20}
                step={1}
                onChange={(verticalTabGap) => onUpdateSettings({ verticalTabGap })}
              />

              <SelectSettingRow
                label="Rail Alignment"
                description="Content alignment inside vertical tabs."
                value={settings.verticalTabAlign}
                options={[
                  { value: 'left', label: 'Left' },
                  { value: 'center', label: 'Center' },
                  { value: 'right', label: 'Right' },
                ]}
                onChange={(verticalTabAlign) =>
                  onUpdateSettings({ verticalTabAlign: verticalTabAlign as BrowserSettings['verticalTabAlign'] })
                }
              />
            </SectionBlock>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                className="pill-btn"
                onClick={() =>
                  onUpdateSettings({
                    tabShape: 'rounded',
                    tabWidth: 132,
                    tabMinWidth: 86,
                    tabMaxWidth: 210,
                    tabHeight: 32,
                    tabSpacing: 2,
                    tabRadius: 9,
                    tabFontSize: 12,
                    tabFontWeight: 400,
                    tabFontFamily: '',
                    tabFontStyle: 'normal',
                    tabTextTransform: 'none',
                    tabLetterSpacing: 0,
                    tabTextColor: '',
                    tabInactiveOpacity: 0.78,
                    tabBackgroundMode: 'theme',
                    tabBackgroundColor: '',
                    tabBackgroundImage: '',
                    tabBackgroundFit: 'cover',
                    tabBackgroundPosition: 'center',
                    tabBackgroundOpacity: 0.82,
                    tabBackgroundBlur: 0,
                    tabBackgroundBrightness: 1,
                    tabBorderWidth: 1,
                    tabBorderColor: '',
                    tabShadow: 0,
                    tabIndicator: 'none',
                    tabHoverEffect: 'fade',
                    tabAnimation: 'smooth',
                    tabShowFavicon: true,
                    tabShowTitle: true,
                    tabShowCloseButton: true,
                    tabCloseOnHover: true,
                    tabShowGroupLabels: true,
                    tabShowSecureIcon: false,
                    tabFaviconSize: 14,
                    tabPreviewWidth: 240,
                    tabPreviewHeight: 150,
                    tabPreviewDelay: 320,
                    tabPreviewOpacity: 0.94,
                    tabStripBackgroundMode: 'theme',
                    tabStripBackgroundColor: '',
                    tabStripBackgroundImage: '',
                    tabStripBackgroundOpacity: 0.5,
                    tabStripBlur: 18,
                    verticalTabWidth: 224,
                    verticalTabHeight: 32,
                    verticalTabGap: 4,
                    verticalTabAlign: 'left',
                  })
                }
              >
                Reset tab styles
              </button>
            </div>
          </div>
        )}

        {section === 'search' && (
          <SectionBlock title="Search &amp; Homepage" subtitle="Choose a preset engine or define your own URL template with %s.">
            <SettingRow label="Default Search Engine" description="Used when typing queries into the address bar.">
              <select
                value={settings.searchEngine}
                onChange={(e) => onUpdateSettings({ searchEngine: e.target.value as BrowserSettings['searchEngine'] })}
                style={selectStyle}
              >
                <option value="aether">Aether Search (AI answers)</option>
                <option value="google">Google</option>
                <option value="duckduckgo">DuckDuckGo</option>
                <option value="bing">Bing</option>
                <option value="brave">Brave Search</option>
                <option value="ecosia">Ecosia</option>
                <option value="startpage">Startpage</option>
                <option value="yahoo">Yahoo</option>
                <option value="perplexity">Perplexity</option>
                <option value="custom">Custom engine</option>
              </select>
            </SettingRow>
            {settings.searchEngine === 'custom' && (
              <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={cardHeading}><Search size={15} /> Custom search engine</div>
                <input
                  value={settings.customSearchEngines?.[0]?.name || ''}
                  onChange={(e) => {
                    const current = settings.customSearchEngines?.[0] || { id: 'custom-1', name: 'Custom', urlTemplate: '' };
                    onUpdateSettings({ customSearchEngines: [{ ...current, name: e.target.value }] });
                  }}
                  placeholder="Engine name"
                  style={selectStyle}
                />
                <input
                  value={settings.customSearchEngines?.[0]?.urlTemplate || ''}
                  onChange={(e) => {
                    const current = settings.customSearchEngines?.[0] || { id: 'custom-1', name: 'Custom', urlTemplate: '' };
                    onUpdateSettings({ customSearchEngines: [{ ...current, urlTemplate: e.target.value }] });
                  }}
                  placeholder="https://example.com/search?q=%s"
                  style={selectStyle}
                />
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Use <code>%s</code> where the query should be inserted.</div>
              </div>
            )}
            <SettingRow label="Home Page" description="Loaded on new tabs and on browser startup.">
              <input
                value={settings.homepage}
                onChange={(e) => onUpdateSettings({ homepage: e.target.value })}
                placeholder="aether://newtab"
                style={{ ...selectStyle, width: 260 }}
              />
            </SettingRow>
          </SectionBlock>
        )}
        {section === 'aether' && (
          <div className="animate-panel" style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
            <div>
              <h2 style={{ fontSize: 20, fontWeight: 500, letterSpacing: '-0.02em', marginBottom: 6 }}>
                Attendent & Aether Search
              </h2>
              <p style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                Attendent runs on Aether Core by default: a local engine with no API key, account, or model download.
                External providers and Google Programmable Search credentials are optional overrides and are encrypted with Windows SafeStorage.
              </p>
            </div>

            <form onSubmit={saveAIConfig} style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={cardHeading}>
                <Sparkles size={15} /> ATTENDENT / AETHER CORE
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                {localEngine
                  ? 'Aether Core is active locally. It answers questions, calculates, summarizes page context, and compares tabs with no key or network call.'
                  : 'An external provider is active. If the connection fails, Aether Core answers locally as a fallback.'}
              </div>
              <div style={gridStyle}>
                <label style={fieldLabelStyle}>
                  Engine
                  <select
                    value={aiConfig.provider}
                    onChange={(e) => {
                      const p = e.target.value as AIProviderSetting;
                      const defaultModels: Record<AIProviderSetting, string> = {
                        aether: 'aether-core-1',
                        auto: 'auto',
                        gemini: 'gemini-2.5-flash',
                        openai: 'gpt-4o-mini',
                        anthropic: 'claude-3-5-sonnet-latest',
                        custom: 'llama3.2',
                      };
                      setAiConfig({ ...aiConfig, provider: p, model: defaultModels[p] });
                    }}
                    style={selectStyle}
                  >
                    <option value="aether">Aether Core (built in, no key)</option>
                    <option value="auto">Auto-detect from key</option>
                    <option value="gemini">Google Gemini</option>
                    <option value="openai">OpenAI</option>
                    <option value="anthropic">Anthropic Claude</option>
                    <option value="custom">Custom / OpenAI-compatible</option>
                  </select>
                </label>
                {!localEngine && (
                  <label style={fieldLabelStyle}>
                    Model
                    <input
                      value={aiConfig.model}
                      onChange={(e) => setAiConfig({ ...aiConfig, model: e.target.value })}
                      placeholder="auto"
                      style={selectStyle}
                    />
                  </label>
                )}
              </div>
              {!localEngine && (
                <>
                  <label style={fieldLabelStyle}>
                    API Key {aiConfig.hasKey ? `â€¢ saved ${aiConfig.apiKeyMasked}` : ''}
                    <input
                      type="password"
                      value={aiConfig.apiKey}
                      onChange={(e) => setAiConfig({ ...aiConfig, apiKey: e.target.value })}
                      placeholder="Gemini AIzaâ€¦ / OpenAI sk-â€¦ / Anthropic sk-ant-â€¦"
                      autoComplete="off"
                      style={selectStyle}
                    />
                  </label>
                  {(aiConfig.provider === 'custom' || aiConfig.provider === 'auto') && (
                    <label style={fieldLabelStyle}>
                      Base URL {aiConfig.provider === 'auto' ? '(optional)' : ''}
                      <input
                        value={aiConfig.baseUrl}
                        onChange={(e) => setAiConfig({ ...aiConfig, baseUrl: e.target.value })}
                        placeholder="https://api.example.com/v1"
                        style={selectStyle}
                      />
                    </label>
                  )}
                </>
              )}
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <button type="submit" className="pill-btn">{localEngine ? 'Use Aether Core' : 'Save Attendent provider'}</button>
                {aiNotice && <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{aiNotice}</span>}
              </div>
            </form>

            <form onSubmit={saveSearchConfig} style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={cardHeading}>
                <Globe size={15} /> AETHER SEARCH / GOOGLE CUSTOM SEARCH
              </div>
              <SettingRow label="Enable Aether Search" description="Use branded search results with an Attendent-written answer.">
                <Toggle checked={searchConfig.enabled} onChange={(v) => setSearchConfig({ ...searchConfig, enabled: v })} />
              </SettingRow>
              <label style={fieldLabelStyle}>
                Search Engine ID (cx)
                <input
                  value={searchConfig.cx}
                  onChange={(e) => setSearchConfig({ ...searchConfig, cx: e.target.value })}
                  placeholder="0123456789abcdef:xyz"
                  style={selectStyle}
                />
              </label>
              <label style={fieldLabelStyle}>
                Google API Key {searchConfig.hasKey ? `â€¢ saved ${searchConfig.apiKeyMasked}` : ''}
                <input
                  type="password"
                  value={searchConfig.apiKey}
                  onChange={(e) => setSearchConfig({ ...searchConfig, apiKey: e.target.value })}
                  placeholder="AIzaâ€¦"
                  autoComplete="off"
                  style={selectStyle}
                />
              </label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <button type="submit" className="pill-btn">Save Aether Search</button>
                {searchConfig.hasKey && (
                  <button type="button" className="pill-btn" onClick={clearSearchKey}>Remove key</button>
                )}
                {searchNotice && <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{searchNotice}</span>}
              </div>
              <div style={{ fontSize: 11.5, lineHeight: 1.6, color: 'var(--text-muted)' }}>
                Set Default Search Engine to â€œAether Searchâ€ in Search &amp; Homepage. With an Attendent key connected,
                each search returns a synthesized answer with numbered source links.
              </div>
            </form>
          </div>
        )}

        {section === 'vpn' && (
          <SectionBlock title="Built-in VPN / Proxy" subtitle="Route browser traffic through an HTTP/HTTPS/SOCKS proxy. Use a provider or your own endpoint.">
            <SettingRow label="Enable VPN" description="Applies to the browser session through Chromium proxy settings.">
              <Toggle checked={settings.vpnEnabled} onChange={(v) => onUpdateSettings({ vpnEnabled: v })} />
            </SettingRow>
            <SettingRow label="Protocol" description="SOCKS5 is recommended for most VPN/proxy endpoints.">
              <select
                value={settings.vpnProtocol}
                onChange={(e) => onUpdateSettings({ vpnProtocol: e.target.value as BrowserSettings['vpnProtocol'] })}
                style={selectStyle}
              >
                <option value="socks5">SOCKS5</option>
                <option value="socks4">SOCKS4</option>
                <option value="https">HTTPS proxy</option>
                <option value="http">HTTP proxy</option>
              </select>
            </SettingRow>
            <SettingRow label="Host" description="Proxy/VPN server hostname or IP.">
              <input value={settings.vpnHost} onChange={(e) => onUpdateSettings({ vpnHost: e.target.value })} placeholder="vpn.example.com" style={{ ...selectStyle, width: 260 }} />
            </SettingRow>
            <SettingRow label="Port" description="Proxy port exposed by your provider.">
              <input type="number" min={1} max={65535} value={settings.vpnPort} onChange={(e) => onUpdateSettings({ vpnPort: Number(e.target.value || 1080) })} style={{ ...selectStyle, width: 120 }} />
            </SettingRow>
            <SettingRow label="Bypass hosts" description="Comma/semicolon separated hosts that should bypass the proxy.">
              <input value={settings.vpnBypassHosts} onChange={(e) => onUpdateSettings({ vpnBypassHosts: e.target.value })} placeholder="<local>;localhost;127.0.0.1;::1" style={{ ...selectStyle, width: 340 }} />
            </SettingRow>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.6 }}>
              Aether applies this as a browser proxy. It does not create a VPN account or tunnel by itself; provide a trusted proxy/VPN endpoint.
            </div>
          </SectionBlock>
        )}

        {section === 'privacy' && (
          <SectionBlock title="Privacy, Security & Passwords" subtitle="Chromium-native security & OS-encrypted credential vault.">
            <SettingRow
              label="Aegis Shield"
              description="Built-in ad, tracker, annoyance and miner filtering with per-site control."
            >
              <button
                className="pill-btn"
                onClick={() => window.aether.tabs.create({ url: 'aether://adblock' })}
              >
                <Shield size={12} /> Open shield
              </button>
            </SettingRow>
            <SettingRow label="HTTPS-Only Upgrade" description="Automatically upgrades http:// navigation to https://.">
              <Toggle checked={settings.httpsOnly} onChange={(v) => onUpdateSettings({ httpsOnly: v })} />
            </SettingRow>
            <SettingRow label="Clear Browser Cache" description="Purges Chromium disk & memory cache.">
              <button
                className="pill-btn"
                onClick={async () => {
                  await window.aether.browser.clearCache();
                  setCacheNotice('Cache cleared.');
                  setTimeout(() => setCacheNotice(''), 2500);
                }}
              >
                <Trash2 size={12} /> {cacheNotice || 'Clear Cache'}
              </button>
            </SettingRow>

            <div style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid var(--border-hairline)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, fontSize: 13, fontWeight: 600 }}>
                <KeyRound size={14} /> Password Vault (OS SafeStorage Encrypted)
              </div>
              <form onSubmit={handleSavePassword} style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                <input
                  placeholder="Origin (e.g. github.com)"
                  value={newPw.origin}
                  onChange={(e) => setNewPw({ ...newPw, origin: e.target.value })}
                  style={{ ...selectStyle, flex: 1 }}
                />
                <input
                  placeholder="Username"
                  value={newPw.username}
                  onChange={(e) => setNewPw({ ...newPw, username: e.target.value })}
                  style={{ ...selectStyle, flex: 1 }}
                />
                <input
                  type="password"
                  placeholder="Password"
                  value={newPw.password}
                  onChange={(e) => setNewPw({ ...newPw, password: e.target.value })}
                  style={{ ...selectStyle, flex: 1 }}
                />
                <button type="submit" className="pill-btn">Save</button>
              </form>
              {passwords.map((p) => (
                <div
                  key={p.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '8px 12px',
                    borderRadius: 8,
                    border: '1px solid var(--border-hairline)',
                    marginBottom: 6,
                    fontSize: 12,
                  }}
                >
                  <span>
                    <strong>{p.origin}</strong> â€” {p.username}
                  </span>
                  <button
                    className="icon-btn"
                    onClick={async () => setPasswords(await window.aether.browser.deletePassword(p.id))}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              ))}
            </div>
          </SectionBlock>
        )}

        {section === 'downloads' && (
          <SectionBlock title="Downloads" subtitle="Files downloaded through Chromium are saved to your Windows Downloads folder.">
            {downloads.length === 0 && <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>No downloads yet.</div>}
            {downloads.map((d) => (
              <div
                key={d.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: 12,
                  borderRadius: 10,
                  border: '1px solid var(--border-hairline)',
                  background: 'var(--bg-surface)',
                  marginBottom: 8,
                }}
              >
                <div>
                  <div style={{ fontSize: 13, fontWeight: 500 }}>{d.filename}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    {d.state} Â· {Math.round(d.receivedBytes / 1024)} KB
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  {d.state === 'completed' && (
                    <button className="pill-btn" onClick={() => onDownloadAction(d.id, 'open')}>Open</button>
                  )}
                  <button className="pill-btn" onClick={() => onDownloadAction(d.id, 'folder')}>Show in Folder</button>
                </div>
              </div>
            ))}
          </SectionBlock>
        )}

        {section === 'extensions' && (
          <SectionBlock title="Chromium Extensions" subtitle="Load unpacked Chrome extensions (Manifest V2/V3) directly into the Chromium session.">
            <button className="pill-btn" onClick={onLoadExtension} style={{ marginBottom: 16 }}>
              + Load Unpacked Extension Folder
            </button>
            {extensions.length === 0 && (
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>No extensions loaded.</div>
            )}
            {extensions.map((ext) => (
              <div
                key={ext.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: 12,
                  borderRadius: 10,
                  border: '1px solid var(--border-hairline)',
                  background: 'var(--bg-surface)',
                  marginBottom: 8,
                }}
              >
                <div>
                  <div style={{ fontSize: 13, fontWeight: 500 }}>{ext.name} (v{ext.version})</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{ext.path}</div>
                </div>
                <button className="pill-btn" onClick={() => onRemoveExtension(ext.id)}>Remove</button>
              </div>
            ))}
          </SectionBlock>
        )}

        {section === 'shortcuts' && (
          <SectionBlock title="Keyboard Shortcuts" subtitle="Precision keyboard navigation across AETHER.">
            {[
              ['New Tab', 'Ctrl + T'],
              ['Close Tab', 'Ctrl + W'],
              ['Incognito Tab', 'Ctrl + Shift + N'],
              ['Focus Address Bar', 'Ctrl + L'],
              ['Reload Page', 'Ctrl + R / F5'],
              ['Toggle Sidebar', 'Ctrl + B'],
              ['Toggle Attendent AI', 'Ctrl + Shift + A'],
              ['Open Settings', 'Ctrl + ,'],
              ['Fullscreen', 'F11'],
            ].map(([label, key]) => (
              <div
                key={label}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  padding: '10px 0',
                  borderBottom: '1px solid var(--border-hairline)',
                  fontSize: 12.5,
                }}
              >
                <span>{label}</span>
                <kbd
                  style={{
                    fontFamily: 'JetBrains Mono, monospace',
                    fontSize: 11,
                    padding: '2px 8px',
                    borderRadius: 6,
                    border: '1px solid var(--border-strong)',
                    background: 'var(--bg-surface)',
                  }}
                >
                  {key}
                </kbd>
              </div>
            ))}
          </SectionBlock>
        )}

        {section === 'performance' && (
          <SectionBlock title="Performance & Engine" subtitle="Hardware acceleration and one-click Chromium resource tuning.">
            <SettingRow label="Hardware Acceleration" description="Uses GPU compositing for smooth glass blur and 60fps rendering (requires restart).">
              <Toggle
                checked={settings.hardwareAcceleration}
                onChange={(v) => onUpdateSettings({ hardwareAcceleration: v })}
              />
            </SettingRow>

            <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={cardHeading}><Cpu size={15} /> ONE-CLICK OPTIMIZER</div>
              <div style={{ fontSize: 12.5, lineHeight: 1.7, color: 'var(--text-secondary)' }}>
                <strong style={{ color: 'var(--text-primary)' }}>
                  {perfStatus?.enabled ? 'Optimized profile active' : 'Standard profile'}
                </strong>
                <div>
                  Applies a low-overhead Chromium launch profile, suspends idle background tabs after{' '}
                  {perfStatus ? Math.round(perfStatus.hibernateAfterMs / 1000) : 90} seconds, drops DWM blur and
                  layered alpha, disables tab hover thumbnails, and coalesces browser IPC. Aether Search, Attendent,
                  Aegis Shield, and the YouTube mini player remain fully active.
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <button className="pill-btn" onClick={() => runOptimizer(false)} disabled={perfBusy}>
                  {perfBusy ? 'Applying & restartingâ€¦' : perfStatus?.enabled ? 'Re-apply optimization' : 'Optimize Browser'}
                </button>
                {perfStatus?.enabled && (
                  <button className="pill-btn" onClick={() => runOptimizer(true)} disabled={perfBusy}>
                    Restore standard profile
                  </button>
                )}
                {perfNotice && <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{perfNotice}</span>}
              </div>
              {perfStatus?.enabled && (
                <div style={{ fontSize: 10.5, lineHeight: 1.6, color: 'var(--text-muted)', fontFamily: 'JetBrains Mono, monospace' }}>
                  {perfStatus.switches.join(' Â· ')}
                </div>
              )}
            </div>
          </SectionBlock>
        )}

        {section === 'default' && (
          <SectionBlock title="Default Browser" subtitle="Register Aether for web links and send signed association changes through Windows Settings.">
            <SettingRow
              label="Default web browser"
              description={defaultStatus?.isDefault ? 'Aether handles HTTP and HTTPS links on this device.' : 'Chrome, Edge, or another browser currently handles web links.'}
            >
              <span
                style={{
                  fontSize: 11,
                  letterSpacing: '0.1em',
                  color: defaultStatus?.isDefault ? 'var(--text-primary)' : 'var(--text-muted)',
                }}
              >
                {defaultStatus?.isDefault ? 'AETHER DEFAULT' : 'NOT DEFAULT'}
              </span>
            </SettingRow>
            <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={cardHeading}><Globe size={15} /> REGISTERED HANDLERS</div>
              <div style={{ fontSize: 12, lineHeight: 1.8, color: 'var(--text-secondary)', fontFamily: 'JetBrains Mono, monospace' }}>
                <div>http Â· {defaultStatus?.http || 'unset'}</div>
                <div>https Â· {defaultStatus?.https || 'unset'}</div>
                <div>.html Â· {defaultStatus?.html || 'unset'}</div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <button className="pill-btn" onClick={makeDefaultBrowser}>
                  {defaultStatus?.isDefault ? 'Open default apps' : 'Make Aether default browser'}
                </button>
                {defaultNotice && <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{defaultNotice}</span>}
              </div>
            </div>
          </SectionBlock>
        )}

        {section === 'updates' && (
          <SectionBlock title="Updates" subtitle="GitHub Releases delivery with SHA-256 verification and staged silent installation.">
            <SettingRow
              label="Check for updates at startup"
              description="Checks the signed release feed six seconds after launch and surfaces new versions here."
            >
              <Toggle
                checked={Boolean(updateStatus?.autoCheck)}
                onChange={(v) => updateToggle('autoCheck', v)}
              />
            </SettingRow>
            <SettingRow
              label="Automatically download updates"
              description="Stages a verified installer in the background as soon as a newer release is found."
            >
              <Toggle
                checked={Boolean(updateStatus?.autoDownload)}
                onChange={(v) => updateToggle('autoDownload', v)}
              />
            </SettingRow>

            <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={cardHeading}><RefreshCw size={15} /> RELEASE CHANNEL</div>
              <div style={{ fontSize: 13, lineHeight: 1.8, color: 'var(--text-secondary)' }}>
                <strong style={{ color: 'var(--text-primary)', fontSize: 14 }}>{updateTitle}</strong>
                <div>Current version: {updateStatus?.currentVersion || 'â€”'}</div>
                <div>
                  Available version: {updateStatus?.update?.version || 'none'} Â·{' '}
                  {updateStatus?.update?.installer?.size ? formatBytes(updateStatus.update.installer.size) : 'size unknown'}
                </div>
                <div>
                  Last checked:{' '}
                  {updateStatus?.lastCheckedAt ? new Date(updateStatus.lastCheckedAt).toLocaleString() : 'never'}
                </div>
                <div style={{ color: 'var(--text-muted)', fontFamily: 'JetBrains Mono, monospace', fontSize: 10.5, wordBreak: 'break-all' }}>
                  {updateStatus?.feed || 'GitHub Releases'}
                  {updateStatus?.feedSource ? ` Â· ${updateStatus.feedSource}` : ''}
                </div>
                {updateStatus?.update?.notes && (
                  <div style={{ marginTop: 8, whiteSpace: 'pre-wrap', color: 'var(--text-muted)' }}>
                    {String(updateStatus.update.notes).slice(0, 900)}
                  </div>
                )}
              </div>

              {updateStatus?.state === 'downloading' && (
                <div style={{ height: 5, borderRadius: 99, overflow: 'hidden', background: 'var(--bg-chrome)' }}>
                  <div
                    style={{
                      width: `${Math.max(2, Math.min(100, updateStatus.progress || 0))}%`,
                      height: '100%',
                      background: 'var(--text-primary)',
                      transition: 'width 180ms ease',
                    }}
                  />
                </div>
              )}
              {updateStatus?.state === 'downloading' && (
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{updateStatus.progress || 0}% Â· SHA-256 verified after download</div>
              )}

              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <button className="pill-btn" onClick={runUpdateCheck} disabled={updateBusy || updateStatus?.state === 'checking'}>
                  {updateStatus?.state === 'checking' ? 'Checkingâ€¦' : 'Check for updates'}
                </button>
                {(updateStatus?.state === 'available' || updateStatus?.state === 'error') && updateStatus?.update && (
                  <button className="pill-btn" onClick={runUpdateDownload} disabled={updateBusy || updateStatus?.state === 'downloading'}>
                    {updateStatus?.state === 'downloading' ? 'Downloadingâ€¦' : 'Download update'}
                  </button>
                )}
                {updateStatus?.state === 'downloaded' && (
                  <button className="pill-btn" onClick={runUpdateInstall} disabled={updateBusy}>
                    Install &amp; restart
                  </button>
                )}
                {updateStatus?.state === 'downloaded' && (
                  <button className="pill-btn" onClick={discardUpdateFile} disabled={updateBusy}>Discard installer</button>
                )}
                {updateStatus?.update && updateStatus?.state !== 'downloaded' && (
                  <button className="pill-btn" onClick={skipUpdateVersion} disabled={updateBusy}>Skip this version</button>
                )}
                {updateStatus?.update?.tag && (
                  <button className="pill-btn" onClick={openReleaseNotes}>Release notes</button>
                )}
                {updateNotice && <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{updateNotice}</span>}
              </div>

              {updateStatus?.error && (
                <div style={{ fontSize: 11.5, color: '#d18b7b', fontFamily: 'JetBrains Mono, monospace' }}>
                  {updateStatus.error}
                </div>
              )}
            </div>
          </SectionBlock>
        )}

        {section === 'about' && (
          <SectionBlock title="AETHER Browser" subtitle="Next-Generation Monochromatic Titanium & Glass Browser.">
            <div style={{ fontSize: 13, lineHeight: 1.8, color: 'var(--text-secondary)' }}>
              <div><strong>Version:</strong> {updateStatus?.currentVersion || '1.0.2'} (2027 Architecture)</div>
              <div><strong>Engine:</strong> Chromium + Electron WebContentsView</div>
              <div><strong>AI Companion:</strong> ATTENDENT Modular Engine</div>
            </div>
          </SectionBlock>
        )}
      </div>
    </div>
  );
};

const selectStyle: React.CSSProperties = {
  padding: '6px 10px',
  borderRadius: 8,
  border: '1px solid var(--border-strong)',
  background: 'var(--bg-surface)',
  color: 'var(--text-primary)',
  fontSize: 12,
  outline: 'none',
};

const cardStyle: React.CSSProperties = {
  padding: 18,
  borderRadius: 14,
  border: '1px solid var(--border-hairline)',
  background: 'var(--bg-surface)',
};

const cardHeading: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  fontSize: 11,
  letterSpacing: '0.16em',
  color: 'var(--text-secondary)',
};

const gridStyle: React.CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
  gap: 12,
};

const fieldLabelStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 6,
  fontSize: 11.5,
  color: 'var(--text-secondary)',
};

const SelectSettingRow: React.FC<{
  label: string;
  description: string;
  value: string;
  options: Array<{ value: string; label: string }>;
  onChange: (value: string) => void;
}> = ({ label, description, value, options, onChange }) => (
  <SettingRow label={label} description={description}>
    <select value={value} onChange={(e) => onChange(e.target.value)} style={selectStyle}>
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  </SettingRow>
);

const RangeSettingRow: React.FC<{
  label: string;
  description: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}> = ({ label, description, value, min, max, step, onChange }) => (
  <SettingRow label={label} description={description}>
    <input
      type="range"
      aria-label={label}
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(parseFloat(e.target.value))}
      style={{ width: 190, accentColor: 'var(--titanium-white)' }}
    />
  </SettingRow>
);

const TextSettingRow: React.FC<{
  label: string;
  description: string;
  value: string;
  placeholder?: string;
  onChange: (value: string) => void;
}> = ({ label, description, value, placeholder, onChange }) => (
  <SettingRow label={label} description={description}>
    <input
      aria-label={label}
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      style={{ ...selectStyle, width: 240 }}
    />
  </SettingRow>
);

const BackgroundPickerRow: React.FC<{
  label: string;
  description: string;
  value: string;
  fit: string;
  position: string;
  opacity: number;
  blur: number;
  onChange: (value: string) => void;
  onFitChange: (value: string) => void;
  onPositionChange: (value: string) => void;
  onOpacityChange: (value: number) => void;
  onBlurChange: (value: number) => void;
}> = ({
  label,
  description,
  value,
  fit,
  position,
  opacity,
  blur,
  onChange,
  onFitChange,
  onPositionChange,
  onOpacityChange,
  onBlurChange,
}) => {
  const fileRef = React.useRef<HTMLInputElement>(null);
  const [notice, setNotice] = useState('');

  const loadFile = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setNotice('Choose an image file.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setNotice('Image must be under 8 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      if (result.startsWith('data:image/')) {
        onChange(result);
        setNotice('');
      } else {
        setNotice('That file could not be read as an image.');
      }
    };
    reader.onerror = () => setNotice('That file could not be read.');
    reader.readAsDataURL(file);
  };

  return (
    <div
      style={{
        padding: '14px 16px',
        borderRadius: 12,
        border: '1px solid var(--border-hairline)',
        background: 'var(--bg-surface)',
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 20 }}>
        <div>
          <div style={{ fontSize: 13, fontWeight: 500, marginBottom: 3 }}>{label}</div>
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)', maxWidth: 430 }}>{description}</div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
          {value && (
            <div
              aria-label={`${label} preview`}
              style={{
                width: 42,
                height: 30,
                borderRadius: 7,
                border: '1px solid var(--border-strong)',
                backgroundImage: `url("${value.replace(/"/g, '%22')}")`,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
              }}
            />
          )}
          <button type="button" className="pill-btn" onClick={() => fileRef.current?.click()} style={{ fontSize: 11 }}>
            Choose image
          </button>
          <button
            type="button"
            className="pill-btn"
            onClick={() => onChange('')}
            style={{ fontSize: 11, opacity: value ? 1 : 0.45 }}
          >
            Clear
          </button>
        </div>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={(e) => {
          loadFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <input
        aria-label={`${label} URL`}
        value={value.startsWith('data:') ? '' : value}
        placeholder="Or paste an https:// or file:// image URL"
        onChange={(e) => onChange(e.target.value)}
        style={{ ...selectStyle, width: '100%' }}
      />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        <select aria-label={`${label} fit`} value={fit} onChange={(e) => onFitChange(e.target.value)} style={selectStyle}>
          {FIT_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <select
          aria-label={`${label} position`}
          value={position}
          onChange={(e) => onPositionChange(e.target.value)}
          style={selectStyle}
        >
          {POSITION_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>Opacity {Math.round(opacity * 100)}%</span>
        <input
          type="range"
          aria-label={`${label} opacity`}
          min={0.05}
          max={1}
          step={0.01}
          value={opacity}
          onChange={(e) => onOpacityChange(parseFloat(e.target.value))}
          style={{ width: 140, accentColor: 'var(--titanium-white)' }}
        />
        <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>Blur {blur}px</span>
        <input
          type="range"
          aria-label={`${label} blur`}
          min={0}
          max={40}
          step={1}
          value={blur}
          onChange={(e) => onBlurChange(parseFloat(e.target.value))}
          style={{ width: 120, accentColor: 'var(--titanium-white)' }}
        />
      </div>
      {notice && <div style={{ fontSize: 11, color: '#FF9FB6' }}>{notice}</div>}
    </div>
  );
};

const SectionBlock: React.FC<{ title: string; subtitle: string; children: React.ReactNode }> = ({
  title,
  subtitle,
  children,
}) => (
  <div className="animate-panel">
    <h2 style={{ fontSize: 20, fontWeight: 500, letterSpacing: '-0.02em', marginBottom: 6 }}>{title}</h2>
    <p style={{ fontSize: 12.5, color: 'var(--text-muted)', marginBottom: 24 }}>{subtitle}</p>
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>{children}</div>
  </div>
);

const SettingRow: React.FC<{ label: string; description: string; children: React.ReactNode }> = ({
  label,
  description,
  children,
}) => (
  <div
    style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 20,
      padding: '14px 16px',
      borderRadius: 12,
      border: '1px solid var(--border-hairline)',
      background: 'var(--bg-surface)',
    }}
  >
    <div>
      <div style={{ fontSize: 13, fontWeight: 500, marginBottom: 3 }}>{label}</div>
      <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{description}</div>
    </div>
    {children}
  </div>
);

const ColorSettingRow: React.FC<{
  label: string;
  description: string;
  value: string;
  fallback: string;
  swatches: ColorSwatch[];
  onChange: (value: string) => void;
}> = ({ label, description, value, fallback, swatches, onChange }) => {
  const selected = (value || fallback).toLowerCase();
  return (
    <SettingRow label={label} description={description}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: 7, maxWidth: 470 }}>
        <input
          type="color"
          aria-label={`${label} custom color`}
          value={selected}
          onChange={(e) => onChange(e.target.value.toLowerCase())}
          style={{
            width: 34,
            height: 28,
            padding: 0,
            border: '1px solid var(--border-strong)',
            borderRadius: 8,
            background: 'transparent',
            cursor: 'pointer',
          }}
        />
        <span style={{ fontSize: 10.5, color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>
          {selected.toUpperCase()}
        </span>
        {swatches.map((swatch) => {
          const active = value.toLowerCase() === swatch.value.toLowerCase();
          return (
            <button
              key={swatch.value}
              type="button"
              className="icon-btn"
              title={swatch.label}
              aria-label={`${label} ${swatch.label}`}
              onClick={() => onChange(swatch.value.toLowerCase())}
              style={{
                width: 22,
                height: 22,
                borderRadius: '50%',
                background: swatch.value,
                border: active ? '2px solid var(--text-primary)' : '1px solid var(--border-strong)',
              }}
            />
          );
        })}
        <button
          type="button"
          className="pill-btn"
          onClick={() => onChange('')}
          title="Use the accent and canvas colors built into the current theme"
          style={{ fontSize: 10.5, padding: '5px 9px' }}
        >
          Theme default
        </button>
      </div>
    </SettingRow>
  );
};

const Toggle: React.FC<{ checked: boolean; onChange: (v: boolean) => void }> = ({ checked, onChange }) => (
  <button
    onClick={() => onChange(!checked)}
    style={{
      width: 42,
      height: 24,
      borderRadius: 999,
      border: '1px solid var(--border-strong)',
      background: checked ? 'var(--text-primary)' : 'var(--bg-chrome)',
      position: 'relative',
      cursor: 'pointer',
      transition: 'background 180ms ease',
      flexShrink: 0,
    }}
  >
    <span
      style={{
        position: 'absolute',
        top: 3,
        left: checked ? 21 : 3,
        width: 16,
        height: 16,
        borderRadius: '50%',
        background: checked ? 'var(--pure-black)' : 'var(--text-secondary)',
        transition: 'left 180ms cubic-bezier(0.22, 1, 0.36, 1)',
      }}
    />
  </button>
);
