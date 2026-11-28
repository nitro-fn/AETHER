import { app } from 'electron';
import { BrowserSettings, store } from '../storage/store';

export const TAB_HIBERNATE_MS = 90_000;
export const HIBERNATE_POLL_MS = 20_000;

interface StartupSwitch {
  name: string;
  value?: string;
}

/**
 * Chromium-level switches only take effect before app.ready, so the optimizer
 * persists the profile and restarts through this module. Every switch here
 * removes a background service, network poll, or compositor path that Electron
 * does not use for Aether's custom chrome and WebContentsView tabs.
 */
const PERFORMANCE_SWITCHES: StartupSwitch[] = [
  { name: 'disable-background-networking' },
  { name: 'disable-component-update' },
  { name: 'disable-domain-reliability' },
  { name: 'disable-sync' },
  { name: 'disable-default-apps' },
  { name: 'no-first-run' },
  { name: 'disable-breakpad' },
  { name: 'disable-client-side-phishing-detection' },
  { name: 'enable-features', value: 'CalculateNativeWinOcclusion' },
  {
    name: 'disable-features',
    value: 'Translate,MediaRouter,OptimizationHints,AutofillServerCommunication,InterestFeedContentSuggestions',
  },
];

type BackupKey = 'transparencyEnabled' | 'windowOpacity' | 'backdropMaterial' | 'showTabPreviews' | 'compactMode';

const BACKUP_KEYS: BackupKey[] = [
  'transparencyEnabled',
  'windowOpacity',
  'backdropMaterial',
  'showTabPreviews',
  'compactMode',
];

const BACKUP_DEFAULTS: Record<BackupKey, BrowserSettings[BackupKey]> = {
  transparencyEnabled: true,
  windowOpacity: 0.94,
  backdropMaterial: 'acrylic',
  showTabPreviews: true,
  compactMode: false,
};

const OPTIMIZED_SETTINGS: Partial<BrowserSettings> = {
  performanceMode: true,
  transparencyEnabled: false,
  windowOpacity: 1,
  backdropMaterial: 'none',
  showTabPreviews: false,
  compactMode: true,
};

let switchesApplied = false;
let restartScheduled = false;

export function applyPerformanceSwitches(): void {
  if (switchesApplied) return;
  switchesApplied = true;
  for (const sw of PERFORMANCE_SWITCHES) {
    try {
      if (sw.value) app.commandLine.appendSwitch(sw.name, sw.value);
      else app.commandLine.appendSwitch(sw.name);
    } catch {
      // Unknown switches on older Chromium builds are ignored.
    }
  }
}

export function getPerformanceStatus() {
  const settings = store.getSettings();
  return {
    enabled: settings.performanceMode,
    switches: PERFORMANCE_SWITCHES.map((sw) => (sw.value ? `${sw.name}=${sw.value}` : sw.name)),
    activeSwitches: PERFORMANCE_SWITCHES.map((sw) => ({
      name: sw.name,
      active: app.commandLine.hasSwitch(sw.name),
    })),
    hibernateAfterMs: TAB_HIBERNATE_MS,
    hibernatePollMs: HIBERNATE_POLL_MS,
    transparencyEnabled: settings.transparencyEnabled,
    windowOpacity: settings.windowOpacity,
    backdropMaterial: settings.backdropMaterial,
    showTabPreviews: settings.showTabPreviews,
    hardwareAcceleration: settings.hardwareAcceleration,
    pid: process.pid,
  };
}

export function applyOptimizationProfile() {
  const current = store.getSettings();
  const backup: Partial<BrowserSettings> = { performanceMode: false };
  for (const key of BACKUP_KEYS) {
    backup[key] = current[key] as never;
  }
  store.setPerformanceBackup(backup);
  store.updateSettings(OPTIMIZED_SETTINGS);
  return getPerformanceStatus();
}

export function restoreStandardProfile() {
  const backup = store.getPerformanceBackup();
  const patch: Partial<BrowserSettings> = { performanceMode: false };
  for (const key of BACKUP_KEYS) {
    const candidate = backup[key];
    patch[key] = (candidate === undefined ? BACKUP_DEFAULTS[key] : candidate) as never;
  }
  store.updateSettings(patch);
  store.clearPerformanceBackup();
  return getPerformanceStatus();
}

export function schedulePerformanceRestart(): void {
  if (restartScheduled) return;
  restartScheduled = true;
  // Let the IPC reply reach the renderer before the main process exits.
  setTimeout(() => {
    try {
      app.relaunch();
    } catch {
      // Relaunch keeps process.argv in both packaged and dev launches.
    }
    app.exit(0);
  }, 120);
}
