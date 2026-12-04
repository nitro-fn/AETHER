import { session } from 'electron';
import { store } from '../storage/store';

export interface VpnStatus {
  enabled: boolean;
  connected: boolean;
  protocol: 'http' | 'https' | 'socks4' | 'socks5';
  host: string;
  port: number;
  bypassHosts: string;
  proxyRules: string;
  lastError: string | null;
  appliedAt: number | null;
}

let lastError: string | null = null;
let appliedAt: number | null = null;

function buildProxyRules(protocol: string, host: string, port: number): string {
  const safeHost = host.trim();
  if (!safeHost) return 'direct://';
  if (protocol === 'socks4' || protocol === 'socks5') {
    return `${protocol}://${safeHost}:${port}`;
  }
  // Chromium proxyRules uses scheme=host:port for HTTP/HTTPS proxies.
  return `${protocol}=${safeHost}:${port};direct://`;
}

function normalizeBypass(input: string): string {
  const items = String(input || '')
    .split(/[,\n;]/)
    .map((v) => v.trim())
    .filter(Boolean);
  return items.join(',');
}

export async function applyVpnFromSettings(): Promise<VpnStatus> {
  const settings = store.getSettings();
  const enabled = Boolean(settings.vpnEnabled);
  const host = String(settings.vpnHost || '').trim();
  const port = Number(settings.vpnPort) || 1080;
  const protocol = settings.vpnProtocol || 'socks5';
  const bypass = normalizeBypass(settings.vpnBypassHosts || '<local>;localhost;127.0.0.1;::1');

  try {
    if (enabled && host) {
      await session.defaultSession.setProxy({
        mode: 'fixed_servers',
        proxyRules: buildProxyRules(protocol, host, port),
        proxyBypassRules: bypass,
      });
      appliedAt = Date.now();
      lastError = null;
    } else {
      await session.defaultSession.setProxy({ mode: 'direct' });
      appliedAt = Date.now();
      lastError = null;
    }
  } catch (error) {
    lastError = error instanceof Error ? error.message : String(error);
  }

  return getVpnStatus();
}

export function getVpnStatus(): VpnStatus {
  const settings = store.getSettings();
  const host = String(settings.vpnHost || '').trim();
  const enabled = Boolean(settings.vpnEnabled);
  return {
    enabled,
    connected: enabled && Boolean(host) && !lastError,
    protocol: settings.vpnProtocol || 'socks5',
    host,
    port: Number(settings.vpnPort) || 1080,
    bypassHosts: settings.vpnBypassHosts || '',
    proxyRules: enabled && host ? buildProxyRules(settings.vpnProtocol || 'socks5', host, Number(settings.vpnPort) || 1080) : 'direct://',
    lastError,
    appliedAt,
  };
}
