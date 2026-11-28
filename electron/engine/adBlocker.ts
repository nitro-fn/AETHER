import { BrowserWindow, Session, WebContents, session } from 'electron';
import { store, AdBlockCategory, AdBlockLevel, AdBlockState } from '../storage/store';

export const ADBLOCK_VERSION = '1.0.0';
export const ADBLOCK_ENGINE = 'Aegis Shield';

export interface AdBlockEvent {
  id: string;
  url: string;
  targetHost: string;
  pageHost: string;
  category: AdBlockCategory;
  resourceType: string;
  rule: string;
  ts: number;
}

export interface AdBlockRuleCounts {
  ads: number;
  trackers: number;
  annoyances: number;
  malware: number;
  telemetry: number;
}

const LEVEL_INDEX: Record<AdBlockLevel, number> = { balanced: 1, strict: 2, aggressive: 3 };

const TYPE_MAP: Record<string, string> = {
  mainFrame: 'document',
  subFrame: 'subdocument',
  stylesheet: 'stylesheet',
  script: 'script',
  image: 'image',
  font: 'font',
  object: 'object',
  xhr: 'xmlhttprequest',
  ping: 'ping',
  cspReport: 'csp_report',
  media: 'media',
  webSocket: 'websocket',
  other: 'other',
};

const RESOURCE_TYPES = new Set([
  'document',
  'subdocument',
  'stylesheet',
  'script',
  'image',
  'font',
  'object',
  'xmlhttprequest',
  'ping',
  'media',
  'websocket',
  'other',
]);

const BYTES_BY_TYPE: Record<string, number> = {
  image: 24_000,
  script: 46_000,
  stylesheet: 11_000,
  font: 28_000,
  xmlhttprequest: 8_000,
  media: 260_000,
  subdocument: 62_000,
  object: 40_000,
  websocket: 4_000,
  other: 6_000,
  document: 0,
  ping: 1_000,
  csp_report: 500,
};

/* ------------------------------------------------------------------------- *
 * Built-in filter corpus — AdGuard / uBlock syntax subset.
 *  ||domain^      domain anchor
 *  /path/*        path substring with wildcard
 *  @@             exception
 *  $third-party, $domain=, $script, $image, $xmlhttprequest, $important
 *  ##selector     cosmetic (element hiding)
 * ------------------------------------------------------------------------- */

const NETWORK_BASE: Record<AdBlockCategory, string[]> = {
  ads: [
    '||doubleclick.net^',
    '||googleadservices.com^',
    '||googlesyndication.com^',
    '||pagead2.googlesyndication.com^',
    '||adservice.google.com^',
    '||amazon-adsystem.com^',
    '||adnxs.com^',
    '||adsrvr.org^',
    '||rubiconproject.com^',
    '||pubmatic.com^',
    '||openx.net^',
    '||criteo.com^',
    '||criteo.net^',
    '||taboola.com^',
    '||outbrain.com^',
    '||revcontent.com^',
    '||mgid.com^',
    '||zergnet.com^',
    '||media.net^',
    '||adform.net^',
    '||smartadserver.com^',
    '||33across.com^',
    '||sharethrough.com^',
    '||teads.tv^',
    '||spotxchange.com^',
    '||spotx.tv^',
    '||yieldmo.com^',
    '||indexexchange.com^',
    '||casalemedia.com^',
    '||sovrn.com^',
    '||lijit.com^',
    '||gumgum.com^',
    '||districtm.io^',
    '||bidswitch.net^',
    '||adcolony.com^',
    '||applovin.com^',
    '||inmobi.com^',
    '||chartboost.com^',
    '||vungle.com^',
    '||startapp.com^',
    '||smaato.com^',
    '||ironsrc.com^',
    '||tapjoy.com^',
    '||fyber.com^',
    '||loopme.me^',
    '||moloco.com^',
    '||triplelift.com^',
    '||thetradedesk.com^',
    '||bidr.io^',
    '||1rx.io^',
    '||360yield.com^',
    '||3lift.com^',
    '||adsafeprotected.com^',
    '||advertising.com^',
    '||amobee.com^',
    '||aniview.com^',
    '||appier.net^',
    '||awin1.com^',
    '||bidtellect.com^',
    '||bluekai.com^',
    '||bombora.com^',
    '||brightroll.com^',
    '||buysellads.com^',
    '||carbonads.com^',
    '||clicktale.net^',
    '||connatix.com^',
    '||demdex.net^',
    '||doubleverify.com^',
    '||ezoic.net^',
    '||fastclick.net^',
    '||flashtalking.com^',
    '||freewheel.tv^',
    '||gemius.pl^',
    '||indexww.com^',
    '||innity.com^',
    '||innovid.com^',
    '||intentiq.com^',
    '||kargo.com^',
    '||krxd.net^',
    '||liveintent.com^',
    '||mathtag.com^',
    '||media6degrees.com^',
    '||mediaplex.com^',
    '||moatads.com^',
    '||mookie1.com^',
    '||nativeads.com^',
    '||onaudience.com^',
    '||pixalate.com^',
    '||popads.net^',
    '||popcash.net^',
    '||propellerads.com^',
    '||pubnative.net^',
    '||pulsepoint.com^',
    '||quantcast.com^',
    '||quantserve.com^',
    '||rtbhouse.com^',
    '||seedtag.com^',
    '||siftscience.com^',
    '||simpli.fi^',
    '||smartclip.net^',
    '||sonobi.com^',
    '||springserve.com^',
    '||stackadapt.com^',
    '||telaria.com^',
    '||tribalfusion.com^',
    '||tubemogul.com^',
    '||turn.com^',
    '||undertone.com^',
    '||unrulymedia.com^',
    '||viglink.com^',
    '||viralize.com^',
    '||yieldbot.com^',
    '||yieldlab.net^',
    '||zedo.com^',
    '||zemanta.com^',
    '||adtechus.com^',
    '||adtech.de^',
    '||atwola.com^',
    '||bluelithium.com^',
    '||interclick.com^',
    '||adap.tv^',
    '||admarketplace.net^',
    '||adzerk.net^',
    '||agkn.com^',
    '||adsymptotic.com^',
    '||adtruth.com^',
    '||/adsbygoogle.',
    '||/pagead/',
    '||/adframe.',
    '||/popunder.',
  ],
  trackers: [
    '||google-analytics.com^',
    '||googletagmanager.com^',
    '||googletagservices.com^',
    '||ssl.google-analytics.com^',
    '||stats.g.doubleclick.net^',
    '||connect.facebook.net/en_US/fbevents.js',
    '||facebook.com/tr',
    '||bat.bing.com^',
    '||analytics.tiktok.com^',
    '||analytics.twitter.com^',
    '||static.ads-twitter.com^',
    '||ads.linkedin.com^',
    '||px.ads.linkedin.com^',
    '||snap.licdn.com^',
    '||sc-static.net^',
    '||tr.snapchat.com^',
    '||analytics.yahoo.com^',
    '||mc.yandex.ru^',
    '||top-fwz1.mail.ru^',
    '||static.hotjar.com^',
    '||script.hotjar.com^',
    '||api.mixpanel.com^',
    '||api.amplitude.com^',
    '||api.segment.io^',
    '||cdn.segment.com^',
    '||fullstory.com^',
    '||smartlook.com^',
    '||clarity.ms^',
    '||mouseflow.com^',
    '||inspectlet.com^',
    '||luckyorange.com^',
    '||crazyegg.com^',
    '||heapanalytics.com^',
    '||heap.io^',
    '||kissmetrics.com^',
    '||scorecardresearch.com^',
    '||sb.scorecardresearch.com^',
    '||imrworldwide.com^',
    '||static.chartbeat.com^',
    '||parsely.com^',
    '||nr-data.net^',
    '||bam.nr-data.net^',
    '||sentry.io^',
    '||bugsnag.com^',
    '||rollbar.com^',
    '||logrocket.com^',
    '||appsflyer.com^',
    '||adjust.com^',
    '||branch.io^',
    '||kochava.com^',
    '||singular.net^',
    '||matomo.cloud^',
    '||statcounter.com^',
    '||histats.com^',
    '||woopra.com^',
    '||clicky.com^',
    '||cloudflareinsights.com^',
  ],
  malware: [
    '||coinhive.com^',
    '||coin-hive.com^',
    '||authedmine.com^',
    '||cryptoloot.pro^',
    '||webminepool.com^',
    '||minero.cc^',
    '||crypto-loot.com^',
    '||monerise.com^',
    '||coinimp.com^',
    '||webmine.pro^',
    '||crypto-webminer.com^',
    '||monerominer.rocks^',
    '||static.cpufun.cn^',
    '||www.cpufun.cn^',
    '||freecontent.date^',
    '||freecontent.bid^',
  ],
  telemetry: [
    '||telemetry.mozilla.org^',
    '||incoming.telemetry.mozilla.org^',
    '||telemetry.microsoft.com^',
    '||watson.telemetry.microsoft.com^',
    '||v10.events.data.microsoft.com^',
    '||v20.events.data.microsoft.com^',
    '||settings-win.data.microsoft.com^',
    '||browser.events.data.microsoft.com^',
    '||self.events.data.microsoft.com^',
    '||mobile.events.data.microsoft.com^',
    '||telemetry.officeapps.live.com^',
    '||nexusrules.officeapps.live.com^',
  ],
  annoyances: [],
};

const NETWORK_STRICT: Record<AdBlockCategory, string[]> = {
  ads: [
    '/adserver/',
    '/advert/',
    '/adverts/',
    '/banners/',
    '/sponsors/',
    '/ad_slot',
    '/ad_slots',
    '/ad_banner',
    '/banner_ad',
    '/adunit',
    '/ads/ads.',
  ],
  trackers: ['/gtag/js', '/analytics.js', '/ga.js', '/fbevents.js', '/track.gif', '/beacon.js', '/collect?v='],
  malware: [],
  telemetry: [],
  annoyances: [],
};

const NETWORK_AGGRESSIVE: Record<AdBlockCategory, string[]> = {
  ads: ['/ad/', '/ads/', '/adv/', '-300x250.', '-728x90.', '-160x600.'],
  trackers: ['/pixel.js', '/pixel.gif', '/tracking/'],
  malware: [],
  telemetry: [],
  annoyances: ['||fundingchoicesmessages.google.com^'],
};

interface CosmeticRule {
  selector: string;
  category: AdBlockCategory;
  level: number;
  domains?: string[];
}

const COSMETIC_RULES: CosmeticRule[] = [
  // Level 1 — unambiguous ad containers
  { selector: 'ins.adsbygoogle', category: 'ads', level: 1 },
  { selector: '.adsbygoogle', category: 'ads', level: 1 },
  { selector: '[id^="google_ads"]', category: 'ads', level: 1 },
  { selector: '[id^="div-gpt-ad"]', category: 'ads', level: 1 },
  { selector: '[data-ad-slot]', category: 'ads', level: 1 },
  { selector: '[data-ad-client]', category: 'ads', level: 1 },
  { selector: 'iframe[src*="doubleclick.net"]', category: 'ads', level: 1 },
  { selector: 'iframe[src*="googlesyndication.com"]', category: 'ads', level: 1 },
  { selector: '.taboola', category: 'ads', level: 1 },
  { selector: '#taboola', category: 'ads', level: 1 },
  { selector: '[class^="trc_"]', category: 'ads', level: 1 },
  { selector: '.OUTBRAIN', category: 'ads', level: 1 },
  { selector: '#outbrain_widget', category: 'ads', level: 1 },
  { selector: '[class*="taboola"]', category: 'ads', level: 1 },
  { selector: '[class*="outbrain"]', category: 'ads', level: 1 },
  { selector: '[class*="ad-slot"]', category: 'ads', level: 1 },
  { selector: '[class*="ad-banner"]', category: 'ads', level: 1 },
  { selector: '[class*="ad-container"]', category: 'ads', level: 1 },
  { selector: '[class*="ad-wrapper"]', category: 'ads', level: 1 },
  { selector: '[class*="advertisement"]', category: 'ads', level: 1 },
  { selector: '[aria-label="Advertisement"]', category: 'ads', level: 1 },

  // Level 2 — broader heuristics
  { selector: '[class^="ad-"]', category: 'ads', level: 2 },
  { selector: '[class*="-ad-"]', category: 'ads', level: 2 },
  { selector: '[class$="-ad"]', category: 'ads', level: 2 },
  { selector: '[class*="sponsored"]', category: 'ads', level: 2 },
  { selector: '[class*="native-ad"]', category: 'ads', level: 2 },
  { selector: '[class*="ad-unit"]', category: 'ads', level: 2 },
  { selector: '[class*="adunit"]', category: 'ads', level: 2 },
  { selector: '[class*="ads-container"]', category: 'ads', level: 2 },
  { selector: '[class*="ads-wrapper"]', category: 'ads', level: 2 },
  { selector: '[id*="banner-ad"]', category: 'ads', level: 2 },
  { selector: '[class*="promo-banner"]', category: 'ads', level: 2 },

  // Level 3 — annoyances: consent walls, newsletter modals, social rails
  { selector: '.cookie-banner', category: 'annoyances', level: 3 },
  { selector: '.cookie-consent', category: 'annoyances', level: 3 },
  { selector: '.cookie-notice', category: 'annoyances', level: 3 },
  { selector: '.cookie-popup', category: 'annoyances', level: 3 },
  { selector: '.cookie-modal', category: 'annoyances', level: 3 },
  { selector: '#cookie-banner', category: 'annoyances', level: 3 },
  { selector: '#cookie-consent', category: 'annoyances', level: 3 },
  { selector: '#cookie-notice', category: 'annoyances', level: 3 },
  { selector: '[class*="cookie-consent"]', category: 'annoyances', level: 3 },
  { selector: '[class*="cookie-banner"]', category: 'annoyances', level: 3 },
  { selector: '#onetrust-consent-sdk', category: 'annoyances', level: 3 },
  { selector: '.cmp-container', category: 'annoyances', level: 3 },
  { selector: '[class*="newsletter-modal"]', category: 'annoyances', level: 3 },
  { selector: '[class*="newsletter-popup"]', category: 'annoyances', level: 3 },
  { selector: '[class*="subscribe-modal"]', category: 'annoyances', level: 3 },
  { selector: '[class*="push-notification"]', category: 'annoyances', level: 3 },
  { selector: '[class*="social-share"]', category: 'annoyances', level: 3 },
  { selector: '[class*="share-buttons"]', category: 'annoyances', level: 3 },
  { selector: '.fb-like', category: 'annoyances', level: 3 },
  { selector: '.twitter-share-button', category: 'annoyances', level: 3 },
  { selector: '.addthis_toolbox', category: 'annoyances', level: 3 },
];

/* ------------------------------------------------------------------------- */

interface CompiledRule {
  raw: string;
  category: AdBlockCategory;
  minLevel: number;
  regex: RegExp;
  token: string | null;
  exception: boolean;
  important: boolean;
  thirdParty: boolean;
  firstParty: boolean;
  domains: string[] | null;
  excludeDomains: string[] | null;
  types: string[] | null;
}

function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function patternToRegex(pattern: string): string {
  let out = '';
  for (const ch of pattern) {
    if (ch === '*') out += '.*';
    else if (ch === '^') out += '(?:[^a-zA-Z0-9_\\-.%]|$)';
    else out += escapeRegex(ch);
  }
  return out;
}

function hostMatches(host: string, domain: string): boolean {
  const h = host.toLowerCase();
  const d = domain.toLowerCase().replace(/^\*\./, '');
  return h === d || h.endsWith(`.${d}`);
}

function compileNetworkRule(
  raw: string,
  category: AdBlockCategory,
  minLevel: number
): CompiledRule | null {
  let text = raw.trim();
  if (!text || text.startsWith('!') || text.startsWith('[')) return null;

  let exception = false;
  if (text.startsWith('@@')) {
    exception = true;
    text = text.slice(2);
  }

  let optionsPart = '';
  const dollar = text.lastIndexOf('$');
  if (dollar > 0) {
    optionsPart = text.slice(dollar + 1);
    text = text.slice(0, dollar);
  }

  const rule: CompiledRule = {
    raw,
    category,
    minLevel,
    regex: /$^/,
    token: null,
    exception,
    important: false,
    thirdParty: false,
    firstParty: false,
    domains: null,
    excludeDomains: null,
    types: null,
  };

  if (optionsPart) {
    const domains: string[] = [];
    const excludeDomains: string[] = [];
    const types: string[] = [];
    for (const rawOpt of optionsPart.split(',')) {
      const opt = rawOpt.trim();
      if (!opt) continue;
      if (opt === 'important') rule.important = true;
      else if (opt === 'third-party' || opt === '3p') rule.thirdParty = true;
      else if (opt === '~third-party' || opt === 'first-party' || opt === '1p') rule.firstParty = true;
      else if (opt.startsWith('domain=')) {
        for (const d of opt.slice(7).split('|')) {
          if (!d) continue;
          if (d.startsWith('~')) excludeDomains.push(d.slice(1));
          else domains.push(d);
        }
      } else if (RESOURCE_TYPES.has(opt)) types.push(opt);
    }
    if (domains.length) rule.domains = domains;
    if (excludeDomains.length) rule.excludeDomains = excludeDomains;
    if (types.length) rule.types = types;
  }

  let body = text;
  let prefix = '';
  let suffix = '';

  if (body.startsWith('||')) {
    body = body.slice(2);
    prefix = '^[a-z][a-z0-9+.\\-]*:\\/\\/(?:[^\\/?#]+\\.)?';
    const hostPart = body.split(/[/^$]/)[0];
    rule.token = hostPart.replace(/^\*\.?/, '').toLowerCase();
  } else if (body.startsWith('|')) {
    body = body.slice(1);
    prefix = '^';
  }

  if (body.endsWith('|')) {
    body = body.slice(0, -1);
    suffix = '$';
  }

  try {
    rule.regex = new RegExp(prefix + patternToRegex(body) + suffix, 'i');
  } catch {
    return null;
  }

  return rule;
}

class AdBlocker {
  private rules: CompiledRule[] = [];
  private cosmetic: CosmeticRule[] = COSMETIC_RULES;
  private attachedSessions = new WeakSet<Session>();
  private recent: AdBlockEvent[] = [];
  private sessionBlocked = 0;
  private win: BrowserWindow | null = null;
  private broadcastTimer: NodeJS.Timeout | null = null;
  private flushTimer: NodeJS.Timeout | null = null;
  private cachedRuleCounts: AdBlockRuleCounts = {
    ads: 0,
    trackers: 0,
    annoyances: 0,
    malware: 0,
    telemetry: 0,
  };
  private maxRecent = 80;
  private started = false;

  constructor() {
    this.buildRules();
  }

  private buildRules(): void {
    const out: CompiledRule[] = [];
    const push = (list: Record<AdBlockCategory, string[]>, minLevel: number) => {
      for (const category of Object.keys(list) as AdBlockCategory[]) {
        for (const raw of list[category]) {
          const compiled = compileNetworkRule(raw, category, minLevel);
          if (compiled) out.push(compiled);
        }
      }
    };
    push(NETWORK_BASE, 1);
    push(NETWORK_STRICT, 2);
    push(NETWORK_AGGRESSIVE, 3);
    this.rules = out;
    this.cachedRuleCounts = this.computeRuleCounts();
    this.maxRecent = store.getSettings().performanceMode ? 30 : 80;
  }

  init(win: BrowserWindow): void {
    this.win = win;
    this.attachSession(session.defaultSession);
    if (!this.started) {
      this.started = true;
      const flushMs = store.getSettings().performanceMode ? 15_000 : 5_000;
      this.flushTimer = setInterval(() => store.flush(), flushMs);
      this.flushTimer.unref?.();
    }
  }

  attachSession(sess: Session): void {
    if (this.attachedSessions.has(sess)) return;
    this.attachedSessions.add(sess);

    sess.webRequest.onBeforeRequest({ urls: ['<all_urls>'] }, (details, callback) => {
      try {
        callback(this.decide(details));
      } catch {
        callback({});
      }
    });
  }

  private decide(details: Electron.OnBeforeRequestListenerDetails): { cancel?: boolean } {
    const state = store.getAdBlock();
    if (!state.enabled) return {};
    if (details.resourceType === 'mainFrame') return {};
    if (!/^https?:/i.test(details.url)) return {};

    const pageHost = this.pageHost(details);
    if (pageHost && this.isAllowlisted(pageHost, state.allowlist)) return {};

    const level = LEVEL_INDEX[state.level];
    const typeName = TYPE_MAP[details.resourceType] || 'other';
    const thirdParty = this.isThirdParty(details, pageHost);

    let blocker: CompiledRule | null = null;
    let exception: CompiledRule | null = null;

    for (const rule of this.rules) {
      if (rule.minLevel > level) continue;
      if (!state.categories[rule.category]) continue;
      if (rule.thirdParty && !thirdParty) continue;
      if (rule.firstParty && thirdParty) continue;
      if (rule.types && !rule.types.includes(typeName)) continue;
      if (rule.domains && (!pageHost || !rule.domains.some((d) => hostMatches(pageHost, d)))) continue;
      if (rule.excludeDomains && pageHost && rule.excludeDomains.some((d) => hostMatches(pageHost, d))) continue;
      if (rule.token && !details.url.toLowerCase().includes(rule.token)) continue;
      if (!rule.regex.test(details.url)) continue;

      if (rule.exception) {
        if (!exception) exception = rule;
      } else if (rule.important) {
        blocker = rule;
        break;
      } else if (!blocker) {
        blocker = rule;
      }
    }

    if (!blocker || (exception && !blocker.important)) return {};

    this.record(details, blocker, pageHost, typeName);
    return { cancel: true };
  }

  private pageHost(details: Electron.OnBeforeRequestListenerDetails): string {
    const referrer = (details as { referrer?: string }).referrer;
    if (referrer) {
      try {
        return new URL(referrer).hostname;
      } catch {
        /* fall through */
      }
    }
    return '';
  }

  private isThirdParty(details: Electron.OnBeforeRequestListenerDetails, pageHost: string): boolean {
    if (!pageHost) return false;
    try {
      const target = new URL(details.url).hostname;
      return !hostMatches(target, pageHost) && !hostMatches(pageHost, target);
    } catch {
      return false;
    }
  }

  private isAllowlisted(host: string, allowlist: string[]): boolean {
    return allowlist.some((entry) => hostMatches(host, entry));
  }

  private record(
    details: Electron.OnBeforeRequestListenerDetails,
    rule: CompiledRule,
    pageHost: string,
    typeName: string
  ): void {
    let targetHost = '';
    try {
      targetHost = new URL(details.url).hostname;
    } catch {
      targetHost = details.url;
    }

    const bytes = BYTES_BY_TYPE[typeName] ?? 6_000;
    this.sessionBlocked += 1;
    store.bumpAdBlock(pageHost || targetHost, rule.category, bytes);

    this.recent.unshift({
      id: `blk-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      url: details.url,
      targetHost,
      pageHost,
      category: rule.category,
      resourceType: typeName,
      rule: rule.raw,
      ts: Date.now(),
    });
    if (this.recent.length > this.maxRecent) this.recent.length = this.maxRecent;

    this.scheduleBroadcast();
  }

  private scheduleBroadcast(): void {
    if (this.broadcastTimer) return;
    this.broadcastTimer = setTimeout(() => {
      this.broadcastTimer = null;
      this.broadcast();
    }, 350);
  }

  private broadcast(): void {
    if (!this.win || this.win.isDestroyed()) return;
    this.win.webContents.send('adblock:updated', this.getState());
  }

  private computeRuleCounts(): AdBlockRuleCounts {
    const counts: AdBlockRuleCounts = { ads: 0, trackers: 0, annoyances: 0, malware: 0, telemetry: 0 };
    for (const rule of this.rules) counts[rule.category] += 1;
    for (const rule of this.cosmetic) counts[rule.category] += 1;
    return counts;
  }

  getRuleCounts(): AdBlockRuleCounts {
    return { ...this.cachedRuleCounts };
  }

  getState(): AdBlockState & {
    stats: AdBlockState['stats'] & { sessionBlocked: number };
    recent: AdBlockEvent[];
    ruleCounts: AdBlockRuleCounts;
    version: string;
    engine: string;
  } {
    const state = store.getAdBlock();
    return {
      enabled: state.enabled,
      level: state.level,
      categories: { ...state.categories },
      allowlist: [...state.allowlist],
      stats: {
        totalBlocked: state.stats.totalBlocked,
        dataSavedBytes: state.stats.dataSavedBytes,
        byCategory: { ...state.stats.byCategory },
        byHost: { ...state.stats.byHost },
        sessionBlocked: this.sessionBlocked,
      },
      recent: this.recent.slice(0, this.maxRecent),
      ruleCounts: this.getRuleCounts(),
      version: ADBLOCK_VERSION,
      engine: ADBLOCK_ENGINE,
    };
  }

  setEnabled(enabled: boolean) {
    store.updateAdBlock({ enabled });
    this.broadcast();
    return this.getState();
  }

  setLevel(level: AdBlockLevel) {
    store.updateAdBlock({ level });
    this.broadcast();
    return this.getState();
  }

  setCategory(category: AdBlockCategory, enabled: boolean) {
    const categories = { ...store.getAdBlock().categories, [category]: enabled };
    store.updateAdBlock({ categories });
    this.broadcast();
    return this.getState();
  }

  addSite(host: string) {
    const clean = this.normalizeHost(host);
    if (!clean) return this.getState();
    const allowlist = Array.from(new Set([...store.getAdBlock().allowlist, clean]));
    store.updateAdBlock({ allowlist });
    this.broadcast();
    return this.getState();
  }

  removeSite(host: string) {
    const clean = this.normalizeHost(host);
    const allowlist = store.getAdBlock().allowlist.filter((entry) => entry !== clean);
    store.updateAdBlock({ allowlist });
    this.broadcast();
    return this.getState();
  }

  toggleSite(host: string) {
    const clean = this.normalizeHost(host);
    if (!clean) return this.getState();
    const allowlist = store.getAdBlock().allowlist;
    return allowlist.includes(clean) ? this.removeSite(clean) : this.addSite(clean);
  }

  clearStats() {
    store.resetAdBlockStats();
    this.sessionBlocked = 0;
    this.recent = [];
    this.broadcast();
    return this.getState();
  }

  private normalizeHost(input: string): string {
    if (!input) return '';
    let value = input.trim().toLowerCase();
    if (!value) return '';
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) value = `https://${value}`;
    try {
      return new URL(value).hostname.replace(/^www\./, '');
    } catch {
      return '';
    }
  }

  applyCosmetic(wc: WebContents): void {
    try {
      if (wc.isDestroyed()) return;
      const url = wc.getURL();
      if (!url || !/^https?:/i.test(url)) return;

      const state = store.getAdBlock();
      if (!state.enabled) return;

      const host = new URL(url).hostname;
      if (this.isAllowlisted(host, state.allowlist)) return;

      const level = LEVEL_INDEX[state.level];
      const selectors: string[] = [];
      for (const rule of this.cosmetic) {
        if (!state.categories[rule.category]) continue;
        if (rule.level > level) continue;
        if (rule.domains && !rule.domains.some((d) => hostMatches(host, d))) continue;
        selectors.push(rule.selector);
      }
      if (!selectors.length) return;

      const css = selectors.map((s) => `${s}{display:none!important}`).join('\n');
      wc.insertCSS(css).catch(() => {});
    } catch {
      /* cosmetic failures never block navigation */
    }
  }

  shutdown(): void {
    if (this.flushTimer) clearInterval(this.flushTimer);
    if (this.broadcastTimer) clearTimeout(this.broadcastTimer);
    store.flush();
  }
}

export const adBlocker = new AdBlocker();
