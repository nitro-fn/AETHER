// End-to-end verification for the generated single-file installer.
// Installs to a temp folder, boots the packaged browser over CDP, then uninstalls.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, spawnSync } = require('child_process');

const root = path.join(__dirname, '..');
const version = require(path.join(root, 'package.json')).version;
const downloads = path.join(process.env.USERPROFILE || path.join(root, '..'), 'Downloads');
const installer = path.join(downloads, `Aether-Setup-${version}.exe`);
const target = path.join(process.env.TEMP || os.tmpdir(), 'aether-installer-verify');
const statusFile = path.join(target, 'install-status.txt');
const PORT = 9444;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function rm(p) {
  if (fs.existsSync(p)) fs.rmSync(p, { recursive: true, force: true });
}

function kill(pid) {
  try { spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' }); } catch {}
}

async function waitForStatus() {
  for (let i = 0; i < 180; i += 1) {
    if (fs.existsSync(statusFile)) {
      const s = fs.readFileSync(statusFile, 'utf8');
      if (s.startsWith('OK')) return s;
      if (s.startsWith('FAIL')) throw new Error(s);
    }
    await sleep(500);
  }
  throw new Error('install status timeout');
}

async function getPage() {
  for (let i = 0; i < 60; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const list = await res.json();
      const page = list.find((t) => t.type === 'page' && String(t.url).includes('dist/index.html'));
      if (page && page.webSocketDebuggerUrl) return page;
    } catch {}
    await sleep(500);
  }
  throw new Error('no CDP page target');
}

function cdp(ws) {
  let id = 1;
  const pending = new Map();
  const events = [];
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data);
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
      const n = id++;
      return new Promise((resolve, reject) => {
        pending.set(n, { resolve, reject });
        ws.send(JSON.stringify({ id: n, method, params }));
      });
    },
  };
}

(async () => {
  rm(target);
  const install = spawnSync(installer, ['/silent', target, '/no-shortcuts', '/no-default'], { cwd: downloads, stdio: 'ignore' });
  if (install.status !== 0) throw new Error('installer exit ' + install.status);
  const status = await waitForStatus();

  const required = [
    'Aether.exe',
    'Uninstall.exe',
    'Aether.ico',
    'resources/app/dist/index.html',
    'resources/app/dist-electron/main.js',
    'resources/app/assets/icon.png',
  ];
  const missing = required.filter((f) => !fs.existsSync(path.join(target, f)));
  if (missing.length) throw new Error('missing installed files: ' + missing.join(', '));

  const exe = path.join(target, 'Aether.exe');
  const app = spawn(exe, [`--remote-debugging-port=${PORT}`, `--user-data-dir=${path.join(target, 'user-data')}`], {
    cwd: target,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const log = [];
  app.stdout.on('data', (d) => log.push(String(d)));
  app.stderr.on('data', (d) => log.push(String(d)));

  let page;
  try {
    page = await getPage();
  } catch (e) {
    kill(app.pid);
    throw new Error(e.message + ' log=' + log.join('').slice(-800));
  }

  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });
  const c = cdp(ws);
  await c.send('Runtime.enable');
  await c.send('Log.enable');
  await c.send('Page.enable');
  await sleep(3500);

  const result = await c.send('Runtime.evaluate', {
    expression: `(async () => {
      const shield = window.aether && window.aether.adblock ? await window.aether.adblock.getState() : null;
      const search = window.aether && window.aether.search ? await window.aether.search.config() : null;
      const mini = window.aether && window.aether.miniPlayer ? await window.aether.miniPlayer.state() : null;
      const transparency = window.aether && window.aether.transparency ? await window.aether.transparency.getState() : null;
      const perf = window.aether && window.aether.performance ? await window.aether.performance.status() : null;
      const incognito = window.aether && window.aether.incognito ? await window.aether.incognito.state() : null;
      const update = window.aether && window.aether.update ? await window.aether.update.status() : null;
      const shell = document.querySelector('.aether-shell');
      return {
        theme: document.documentElement.getAttribute('data-theme'),
        shellBg: shell ? getComputedStyle(shell).backgroundColor : null,
        rootChildren: document.getElementById('root')?.children.length ?? -1,
        textLen: document.body.innerText.length,
        text: document.body.innerText.replace(/\\s+/g, ' ').slice(0, 180),
        tabs: document.querySelectorAll('.animate-tab').length,
        hasAetherApi: !!window.aether,
        hasSearchBridge: !!window.aether?.search,
        hasMiniBridge: !!window.aether?.miniPlayer,
        hasPerfBridge: !!window.aether?.performance,
        hasIncognitoBridge: !!window.aether?.incognito,
        hasUpdateBridge: !!window.aether?.update,
        updateState: update ? update.state : null,
        updatePlatform: update ? update.platform : null,
        incognitoActive: incognito ? incognito.active : null,
        incognitoCount: incognito ? incognito.count : null,
        incognitoPartition: incognito ? incognito.partition : null,
        miniOpen: mini ? mini.open : null,
        performanceEnabled: perf ? perf.enabled : null,
        hibernateAfterMs: perf ? perf.hibernateAfterMs : null,
        effectiveOpacity: transparency ? transparency.effectiveOpacity : null,
        searchEnabled: search ? search.enabled : null,
        shieldEnabled: shield ? shield.enabled : null,
        shieldLevel: shield ? shield.level : null,
        shieldRules: shield ? shield.rules : null,
        errors: window.__installVerifyErrors || [],
      };
    })()`,
    awaitPromise: true,
    returnByValue: true,
  });

  const cdpErrors = c.events
    .filter((e) => e.method === 'Runtime.exceptionThrown' || (e.method === 'Log.entryAdded' && e.params.entry.level === 'error'))
    .map((e) => e.method === 'Runtime.exceptionThrown'
      ? 'exception: ' + (e.params.exceptionDetails.exception?.description || e.params.exceptionDetails.text)
      : 'log: ' + e.params.entry.text)
    .slice(0, 5);

  const shot = await c.send('Page.captureScreenshot', { format: 'png' });
  fs.mkdirSync(path.join(root, 'build'), { recursive: true });
  fs.writeFileSync(path.join(root, 'build', 'installed-app.png'), Buffer.from(shot.data, 'base64'));
  ws.close();
  kill(app.pid);

  const uninstaller = path.join(target, 'Uninstall.exe');
  const uninstall = spawnSync(uninstaller, ['/uninstall', '/silent', target], { cwd: target, stdio: 'ignore' });
  if (uninstall.status !== 0) throw new Error('uninstaller exit ' + uninstall.status);

  let removed = false;
  for (let i = 0; i < 30; i += 1) {
    if (!fs.existsSync(target)) { removed = true; break; }
    await sleep(500);
  }

  console.log('INSTALL_RESULT ' + JSON.stringify({
    ok: result.result.value.rootChildren > 0 && result.result.value.textLen > 100 && result.result.value.shieldEnabled === true && result.result.value.hasSearchBridge === true && result.result.value.hasMiniBridge === true && result.result.value.hasPerfBridge === true && result.result.value.hasIncognitoBridge === true && result.result.value.hasUpdateBridge === true && result.result.value.updatePlatform === 'win32' && result.result.value.incognitoPartition === 'aether-incognito' && result.result.value.searchEnabled === true && result.result.value.performanceEnabled === false && result.result.value.hibernateAfterMs === 90000 && result.result.value.effectiveOpacity !== null && removed && cdpErrors.length === 0,
    status,
    installedFiles: required.length,
    app: result.result.value,
    cdpErrors,
    removed,
  }, null, 2));
})().catch((e) => {
  console.error('INSTALL_VERIFY_FAIL ' + (e && e.stack ? e.stack : String(e)));
  process.exit(1);
});
