const { spawn, execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const PORT = 9341;
const root = path.join(__dirname, '..');
const electronBin = path.join(root, 'node_modules', '.bin', 'electron.cmd');
const userData = path.join(process.env.TEMP || 'C:\\Windows\\Temp', 'aether-tab-customization-verify');

try { fs.rmSync(userData, { recursive: true, force: true }); } catch {}

const child = spawn(
  electronBin,
  ['.', `--remote-debugging-port=${PORT}`, `--user-data-dir="${userData}"`],
  { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], shell: true }
);

const out = [];
child.stdout.on('data', (d) => out.push(String(d)));
child.stderr.on('data', (d) => out.push(String(d)));

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function getTarget() {
  for (let i = 0; i < 40; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const list = await res.json();
      const page = list.find((item) => item.type === 'page' && String(item.url).includes('dist/index.html'));
      if (page && page.webSocketDebuggerUrl) return page;
    } catch {}
    await sleep(500);
  }
  return null;
}

function cdp(ws) {
  let nextId = 1;
  const pending = new Map();
  const events = [];
  ws.addEventListener('message', (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(JSON.stringify(msg.error)));
      else resolve(msg.result);
      return;
    }
    if (msg.method) events.push(msg);
  });
  return {
    events,
    send(method, params = {}) {
      const id = nextId++;
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        ws.send(JSON.stringify({ id, method, params }));
      });
    },
  };
}

(async () => {
  const target = await getTarget();
  if (!target) throw new Error('no devtools target: ' + out.join('').slice(-1200));

  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });

  const client = cdp(ws);
  await client.send('Runtime.enable');
  await client.send('Log.enable');
  await client.send('Page.enable');
  await sleep(2500);

  const result = await client.send('Runtime.evaluate', {
    expression: `(async () => {
      const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      const errors = [];
      window.addEventListener('error', (e) => errors.push(String(e.message || '')));
      window.addEventListener('unhandledrejection', (e) => errors.push(String(e.reason && e.reason.message || e.reason)));
      const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==';
      const patch = {
        backgroundImage: image,
        backgroundImageFit: 'stretch',
        backgroundImageOpacity: 0.77,
        tabShape: 'pill',
        tabWidth: 180,
        tabMinWidth: 100,
        tabMaxWidth: 260,
        tabHeight: 44,
        tabSpacing: 8,
        tabRadius: 16,
        tabFontSize: 15,
        tabFontWeight: 700,
        tabFontFamily: 'Segoe UI',
        tabFontStyle: 'italic',
        tabTextTransform: 'uppercase',
        tabLetterSpacing: 1.2,
        tabTextColor: '#ff99b6',
        tabInactiveOpacity: 0.55,
        tabBackgroundMode: 'image',
        tabBackgroundImage: image,
        tabBackgroundFit: 'contain',
        tabBackgroundPosition: 'top',
        tabBackgroundOpacity: 0.9,
        tabBackgroundBlur: 7,
        tabBackgroundBrightness: 1.2,
        tabBorderWidth: 2,
        tabBorderColor: '#75e0d0',
        tabShadow: 14,
        tabIndicator: 'underline',
        tabHoverEffect: 'lift',
        tabAnimation: 'elastic',
        tabShowFavicon: false,
        tabShowTitle: true,
        tabShowCloseButton: true,
        tabCloseOnHover: false,
        tabShowGroupLabels: true,
        tabShowSecureIcon: true,
        tabFaviconSize: 18,
        tabPreviewWidth: 300,
        tabPreviewHeight: 180,
        tabPreviewDelay: 120,
        tabPreviewOpacity: 0.8,
        showTabPreviews: true,
        tabStripBackgroundMode: 'image',
        tabStripBackgroundColor: '#7fb3ff',
        tabStripBackgroundImage: image,
        tabStripBackgroundOpacity: 0.66,
        tabStripBlur: 12,
        verticalTabWidth: 280,
        verticalTabHeight: 46,
        verticalTabGap: 9,
        verticalTabAlign: 'center'
      };
      await window.aether.browser.updateSettings(patch);
      await wait(1300);

      const rootStyle = getComputedStyle(document.documentElement);
      const shell = document.querySelector('.aether-shell');
      const tab = document.querySelector('.animate-tab[data-active="true"]');
      const tabStyle = tab ? getComputedStyle(tab) : null;
      const tabSnapshot = tabStyle ? {
        height: tabStyle.height,
        borderRadius: tabStyle.borderRadius,
        fontSize: tabStyle.fontSize,
        fontWeight: tabStyle.fontWeight,
        fontStyle: tabStyle.fontStyle,
        fontFamily: tabStyle.fontFamily,
        textTransform: tabStyle.textTransform,
        letterSpacing: tabStyle.letterSpacing,
        backgroundImage: tabStyle.backgroundImage.slice(0, 90),
        borderTopColor: tabStyle.borderTopColor,
        borderBottomWidth: tabStyle.borderBottomWidth,
      } : null;
      const persisted = await window.aether.browser.getSettings();

      await window.aether.tabs.create({ url: 'aether://settings?section=tabs' });
      await wait(1300);
      const text = document.body.innerText;
      const uiChecks = {
        material: text.includes('Tab Material'),
        customTabImage: text.includes('Custom Tab Background'),
        customStripImage: text.includes('Custom Tab Strip Image'),
        previews: text.includes('Preview Delay'),
        verticalRail: text.includes('Vertical Rail'),
        reset: text.includes('Reset tab styles'),
        chooseImage: text.includes('Choose image')
      };

      return {
        ok: true,
        errors,
        css: {
          customImage: rootStyle.getPropertyValue('--bg-custom-image'),
          customSize: rootStyle.getPropertyValue('--bg-custom-image-size'),
          customOpacity: rootStyle.getPropertyValue('--bg-custom-image-opacity')
        },
        shell: {
          customBackground: shell ? shell.classList.contains('custom-background') : false
        },
        tab: tabSnapshot,
        persisted: {
          tabShape: persisted.tabShape,
          tabHeight: persisted.tabHeight,
          tabBackgroundMode: persisted.tabBackgroundMode,
          tabStripBackgroundMode: persisted.tabStripBackgroundMode,
          verticalTabAlign: persisted.verticalTabAlign,
          backgroundImage: String(persisted.backgroundImage).slice(0, 30)
        },
        uiChecks
      };
    })()`,
    awaitPromise: true,
    returnByValue: true,
  });

  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
  const value = result.result.value;
  const cdpErrors = client.events
    .filter((event) => event.method === 'Runtime.exceptionThrown' || (event.method === 'Log.entryAdded' && event.params.entry.level === 'error'))
    .map((event) => event.method === 'Runtime.exceptionThrown'
      ? `exception: ${event.params.exceptionDetails.exception?.description || event.params.exceptionDetails.text}`
      : `log: ${event.params.entry.text}`)
    .slice(0, 6);

  const checks = {
    noErrors: (value.errors || []).length === 0 && cdpErrors.length === 0,
    customBackgroundClass: value.shell.customBackground,
    globalImage: value.css.customImage.includes('data:image/png'),
    globalFit: value.css.customSize === '100% 100%',
    globalOpacity: value.css.customOpacity === '0.77',
    tabRendered: Boolean(value.tab),
    tabHeight: value.tab?.height === '44px',
    tabShape: value.tab?.borderRadius === '999px',
    typography: value.tab?.fontSize === '15px' && value.tab?.fontWeight === '700' &&
      value.tab?.fontStyle === 'italic' && value.tab?.textTransform === 'uppercase' &&
      value.tab?.letterSpacing === '1.2px' && value.tab?.fontFamily.includes('Segoe UI'),
    tabImage: value.tab?.backgroundImage.includes('data:image/png'),
    tabBorder: value.tab?.borderTopColor === 'rgb(117, 224, 208)' && value.tab?.borderBottomWidth === '2px',
    persisted: value.persisted.tabShape === 'pill' && value.persisted.tabHeight === 44 &&
      value.persisted.tabBackgroundMode === 'image' && value.persisted.tabStripBackgroundMode === 'image' &&
      value.persisted.verticalTabAlign === 'center' && value.persisted.backgroundImage.startsWith('data:image/png'),
    ui: Object.values(value.uiChecks).every(Boolean),
  };
  const ok = Object.values(checks).every(Boolean);

  console.log('TAB_CUSTOMIZATION_RESULT ' + JSON.stringify({ ok, checks, value, cdpErrors }));

  ws.close();
  try { execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: 'ignore' }); } catch {}
  process.exit(ok ? 0 : 1);
})().catch((err) => {
  console.log('TAB_CUSTOMIZATION_RESULT ' + JSON.stringify({ ok: false, reason: String(err), log: out.join('').slice(-1200) }));
  try { execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: 'ignore' }); } catch {}
  process.exit(1);
});
