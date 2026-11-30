// End-to-end verification for the Aether self-updater and startup prompt.
// Serves a local release feed and installer, then drives the real preload bridge.
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawn, execSync } = require('child_process');

const PORT = 9555;
const FEED_PORT = 9556;
const VERSION = '9.9.9';
const MISSING_VERSION = '9.9.8';
const FALLBACK_VERSION = '9.9.7';
const INSTALLER_NAME = `Aether-Setup-${VERSION}.exe`;
const SIDECAR_NAME = `${INSTALLER_NAME}.sha256`;
const FALLBACK_INSTALLER_NAME = `Aether-Setup-${FALLBACK_VERSION}.exe`;
const FALLBACK_SIDECAR_NAME = `${FALLBACK_INSTALLER_NAME}.sha256`;
const root = path.join(__dirname, '..');
const electronBin = path.join(root, 'node_modules', '.bin', 'electron.cmd');
const userData = path.join(process.env.TEMP || os.tmpdir(), 'aether-update-verify-userdata');
const payload = Buffer.from('AETHER UPDATE VERIFICATION PAYLOAD');
const sha256 = crypto.createHash('sha256').update(payload).digest('hex');
const sidecar = Buffer.from(`${sha256}  ${INSTALLER_NAME}\n`);
const fallbackSidecar = Buffer.from(`${sha256}  ${FALLBACK_INSTALLER_NAME}\n`);
let metadataHits = 0;
let binaryHits = 0;
let fallbackBinaryHits = 0;

// Mirror GitHub Releases: `url` is API metadata JSON; `browser_download_url`
// is the real binary. The updater must hash the latter, never the former.
const feed = {
  tag_name: `v${VERSION}`,
  name: `AETHER ${VERSION} Verification Build`,
  body: 'Local updater verification release.',
  published_at: new Date().toISOString(),
  assets: [
    {
      name: INSTALLER_NAME,
      url: `http://127.0.0.1:${FEED_PORT}/api/assets/1`,
      browser_download_url: `http://127.0.0.1:${FEED_PORT}/${INSTALLER_NAME}`,
      size: payload.length,
      digest: `sha256:${sha256}`,
    },
    {
      name: SIDECAR_NAME,
      url: `http://127.0.0.1:${FEED_PORT}/api/assets/2`,
      browser_download_url: `http://127.0.0.1:${FEED_PORT}/${SIDECAR_NAME}`,
      size: sidecar.length,
      digest: `sha256:${crypto.createHash('sha256').update(sidecar).digest('hex')}`,
    },
  ],
};

const missingFeed = {
  tag_name: `v${MISSING_VERSION}`,
  name: `AETHER ${MISSING_VERSION} Broken Release`,
  body: 'Release published without installer assets.',
  published_at: new Date().toISOString(),
  assets: [],
};

const fallbackFeed = {
  version: FALLBACK_VERSION,
  tag: `v${FALLBACK_VERSION}`,
  name: `AETHER ${FALLBACK_VERSION} Fallback Feed`,
  body: 'Static latest.json release feed.',
  published_at: new Date().toISOString(),
  assets: [
    {
      name: FALLBACK_INSTALLER_NAME,
      url: FALLBACK_INSTALLER_NAME,
      size: payload.length,
      digest: `sha256:${sha256}`,
    },
    {
      name: FALLBACK_SIDECAR_NAME,
      url: FALLBACK_SIDECAR_NAME,
      size: fallbackSidecar.length,
      sha256: crypto.createHash('sha256').update(fallbackSidecar).digest('hex'),
    },
  ],
};

const server = http.createServer((req, res) => {
  if (req.url === '/feed.json') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(feed));
    return;
  }
  if (req.url === '/missing.json') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(missingFeed));
    return;
  }
  if (req.url === '/primary-error.json') {
    res.writeHead(503, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ message: 'primary feed unavailable' }));
    return;
  }
  if (req.url === '/release/latest/download/feed.json') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(fallbackFeed));
    return;
  }
  if (req.url === `/release/latest/download/${FALLBACK_INSTALLER_NAME}`) {
    fallbackBinaryHits += 1;
    res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': payload.length });
    res.end(payload);
    return;
  }
  if (req.url === `/release/latest/download/${FALLBACK_SIDECAR_NAME}`) {
    res.writeHead(200, { 'Content-Type': 'text/plain', 'Content-Length': fallbackSidecar.length });
    res.end(fallbackSidecar);
    return;
  }
  if (req.url === '/api/assets/1' || req.url === '/api/assets/2') {
    metadataHits += 1;
    const name = req.url.endsWith('/1') ? INSTALLER_NAME : SIDECAR_NAME;
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ name, note: 'GitHub API metadata, not the release binary' }));
    return;
  }
  if (req.url === `/${INSTALLER_NAME}`) {
    binaryHits += 1;
    res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': payload.length });
    res.end(payload);
    return;
  }
  if (req.url === `/${SIDECAR_NAME}`) {
    res.writeHead(200, { 'Content-Type': 'text/plain', 'Content-Length': sidecar.length });
    res.end(sidecar);
    return;
  }
  res.writeHead(404);
  res.end('not found');
});

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function listen() {
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(FEED_PORT, '127.0.0.1', resolve);
  });
}

async function getTarget() {
  for (let i = 0; i < 40; i += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const list = await response.json();
      const page = list.find((item) => item.type === 'page' && String(item.url).includes('dist/index.html'));
      if (page && page.webSocketDebuggerUrl) return page;
    } catch { }
    await sleep(500);
  }
  return null;
}

function cdp(ws) {
  let nextId = 1;
  const pending = new Map();
  ws.addEventListener('message', (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(JSON.stringify(msg.error)));
      else resolve(msg.result);
    }
  });
  return {
    send(method, params = {}) {
      const id = nextId++;
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        ws.send(JSON.stringify({ id, method, params }));
      });
    },
  };
}

let child;
let ws;

async function launchApp({
  autoCheck = false,
  feedPath = '/feed.json',
  fallbackPath = '/release/latest/download/feed.json',
} = {}) {
  child = spawn(electronBin, ['.', `--remote-debugging-port=${PORT}`, `--user-data-dir="${userData}"`], {
    cwd: root,
    shell: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env,
      AETHER_UPDATE_FEED_URL: `http://127.0.0.1:${FEED_PORT}${feedPath}`,
      AETHER_UPDATE_FALLBACK_FEED_URL: `http://127.0.0.1:${FEED_PORT}${fallbackPath}`,
      AETHER_UPDATE_AUTO_CHECK: autoCheck ? '1' : '0',
    },
  });
  const logs = [];
  child.stdout.on('data', (chunk) => logs.push(String(chunk)));
  child.stderr.on('data', (chunk) => logs.push(String(chunk)));

  const target = await getTarget();
  if (!target) throw new Error('no devtools target. ' + logs.join('').slice(-1200));

  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });
  const client = cdp(ws);
  await client.send('Runtime.enable');
  const ready = await client.send('Runtime.evaluate', {
    expression: `(async () => {
      const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      for (let i = 0; i < 40; i += 1) {
        if (window.aether && window.aether.update && document.querySelector('.aether-shell')) return true;
        await sleep(200);
      }
      return false;
    })()`,
    awaitPromise: true,
    returnByValue: true,
  });
  if (ready.result.value !== true) throw new Error('renderer did not initialize the update bridge');
  return client;
}

async function closeApp() {
  try { ws?.close(); } catch { }
  try {
    if (child && child.pid) execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: 'ignore' });
  } catch { }
  child = undefined;
  ws = undefined;
  await sleep(800);
}

async function checkOnly(client) {
  return client.send('Runtime.evaluate', {
    expression: `(async () => {
      const api = window.aether && window.aether.update;
      if (!api) return { ok: false, reason: 'missing update bridge' };
      const status = await api.check();
      return {
        ok: true,
        state: status.state,
        version: status.update && status.update.version,
        error: status.error,
        feedSource: status.feedSource,
      };
    })()`,
    awaitPromise: true,
    returnByValue: true,
  });
}

(async () => {
  fs.rmSync(userData, { recursive: true, force: true });
  fs.mkdirSync(userData, { recursive: true });
  await listen();

  const client = await launchApp({ autoCheck: false });

  const result = await client.send('Runtime.evaluate', {
    expression: `(async () => {
      const api = window.aether && window.aether.update;
      if (!api) return { ok: false, reason: 'missing update bridge' };
      window.__updateEvents = [];
      const off = api.onStateChange((status) => window.__updateEvents.push(status.state));
      const initial = await api.status();
      const checked = await api.check();
      await new Promise((resolve) => setTimeout(resolve, 300));
      const rawText = () => document.body.innerText.replace(/\\s+/g, ' ');
      const text = () => rawText().toLowerCase();
      const labels = () => [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim());
      const promptUi = {
        visible: text().includes('update the app'),
        versionLine: rawText().includes('AETHER ${VERSION} is ready'),
        ignore: labels().includes('Ignore'),
        updateNow: labels().includes('Update now'),
      };
      const ignoreButton = [...document.querySelectorAll('button')]
        .find((b) => (b.textContent || '').trim() === 'Ignore');
      if (ignoreButton) ignoreButton.click();
      await new Promise((resolve) => setTimeout(resolve, 150));
      const afterIgnoreVisible = text().includes('update the app');
      const statusAfterIgnore = await api.status();
      const downloaded = await api.download();
      await new Promise((resolve) => setTimeout(resolve, 300));
      const events = window.__updateEvents.slice();
      off && off();
      return {
        ok: true,
        initialState: initial.state,
        autoCheck: initial.autoCheck,
        checkedState: checked.state,
        checkedVersion: checked.update && checked.update.version,
        checkedHashVerified: checked.update && checked.update.installer.verified,
        promptUi,
        afterIgnoreVisible,
        statusAfterIgnoreSkipped: statusAfterIgnore.skippedVersion,
        downloadState: downloaded.state,
        downloadProgress: downloaded.progress,
        downloadedPath: downloaded.downloadedPath,
        eventStates: events,
        error: downloaded.error,
      };
    })()`,
    awaitPromise: true,
    returnByValue: true,
  });

  const value = result.result.value;
  if (!value || !value.ok) throw new Error(JSON.stringify(value || result));
  if (value.initialState !== 'idle') throw new Error('unexpected initial state: ' + value.initialState);
  if (value.autoCheck !== false) throw new Error('auto-check override was not honored');
  if (value.checkedState !== 'available') throw new Error('check did not find available update: ' + JSON.stringify(value));
  if (value.checkedVersion !== VERSION) throw new Error('wrong update version: ' + value.checkedVersion);
  if (!value.checkedHashVerified) throw new Error('checksum metadata missing');
  if (!value.promptUi || !value.promptUi.visible || !value.promptUi.versionLine || !value.promptUi.ignore || !value.promptUi.updateNow) {
    throw new Error('startup update notification missing: ' + JSON.stringify(value.promptUi));
  }
  if (value.afterIgnoreVisible) throw new Error('Ignore did not dismiss the notification');
  if (value.statusAfterIgnoreSkipped) throw new Error('Ignore persisted a skipped version: ' + value.statusAfterIgnoreSkipped);
  if (value.downloadState !== 'downloaded') throw new Error('download failed: ' + JSON.stringify(value));
  if (value.downloadProgress !== 100) throw new Error('download progress did not reach 100');
  if (!value.downloadedPath) throw new Error('downloaded path missing');
  if (!value.eventStates.includes('checking') || !value.eventStates.includes('available') ||
      !value.eventStates.includes('downloading') || !value.eventStates.includes('downloaded')) {
    throw new Error('missing update state events: ' + JSON.stringify(value.eventStates));
  }
  if (!fs.existsSync(value.downloadedPath)) throw new Error('downloaded installer missing before discard');
  const staged = fs.readFileSync(value.downloadedPath);
  if (!staged.equals(payload)) throw new Error('downloaded installer did not match the binary payload');
  if (metadataHits !== 0) throw new Error(`updater fetched ${metadataHits} API metadata document(s) instead of the binary`);
  if (binaryHits !== 1) throw new Error(`updater fetched the installer ${binaryHits} time(s)`);

  const discardResult = await client.send('Runtime.evaluate', {
    expression: `(async () => await window.aether.update.discard())()`,
    awaitPromise: true,
    returnByValue: true,
  });
  const discardedState = discardResult.result.value && discardResult.result.value.state;
  if (discardedState !== 'available') throw new Error('discard did not reset state: ' + discardedState);

  const stagedLeftovers = fs.readdirSync(path.join(userData, 'updates'), { withFileTypes: true })
    .filter((entry) => entry.isFile() && (entry.name === `${VERSION}-${INSTALLER_NAME}` || entry.name.endsWith('.part')));
  if (stagedLeftovers.length) throw new Error('discard left staged files: ' + stagedLeftovers.map((e) => e.name).join(', '));

  await closeApp();

  const reopenedClient = await launchApp({ autoCheck: true });
  const reopenedResult = await reopenedClient.send('Runtime.evaluate', {
    expression: `(async () => {
      const api = window.aether && window.aether.update;
      if (!api) return { ok: false, reason: 'missing update bridge' };
      const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      let status = await api.status();
      for (let i = 0; i < 30 && status.state !== 'available'; i += 1) {
        await sleep(300);
        status = await api.status();
      }
      const rawText = () => document.body.innerText.replace(/\\s+/g, ' ');
      return {
        ok: true,
        state: status.state,
        autoCheck: status.autoCheck,
        promptVisible: rawText().toLowerCase().includes('update the app'),
        versionLine: rawText().includes('AETHER ${VERSION} is ready'),
        skippedVersion: status.skippedVersion,
        error: status.error,
      };
    })()`,
    awaitPromise: true,
    returnByValue: true,
  });

  const reopened = reopenedResult.result.value;
  if (!reopened || !reopened.ok) throw new Error(JSON.stringify(reopened || reopenedResult));
  if (reopened.state !== 'available') throw new Error('startup check did not find update on reopen: ' + JSON.stringify(reopened));
  if (reopened.autoCheck !== true) throw new Error('auto-check was not restored on reopen');
  if (!reopened.promptVisible || !reopened.versionLine) throw new Error('startup prompt did not reappear after reopen: ' + JSON.stringify(reopened));
  if (reopened.skippedVersion) throw new Error('reopen inherited a skipped version: ' + reopened.skippedVersion);

  await closeApp();

  const missingClient = await launchApp({
    autoCheck: false,
    feedPath: '/missing.json',
    fallbackPath: '/missing.json',
  });
  const missingEval = await checkOnly(missingClient);
  const missing = missingEval.result.value;
  if (!missing || !missing.ok) throw new Error(JSON.stringify(missing || missingEval));
  if (missing.state !== 'error') throw new Error('release without assets was not reported as an error: ' + JSON.stringify(missing));
  if (!missing.error || !missing.error.includes('no Windows installer asset')) {
    throw new Error('missing-asset error text was not surfaced: ' + JSON.stringify(missing));
  }

  await closeApp();

  const fallbackClient = await launchApp({
    autoCheck: false,
    feedPath: '/primary-error.json',
    fallbackPath: '/release/latest/download/feed.json',
  });
  const fallbackEval = await checkOnly(fallbackClient);
  const fallback = fallbackEval.result.value;
  if (!fallback || !fallback.ok) throw new Error(JSON.stringify(fallback || fallbackEval));
  if (fallback.state !== 'available') throw new Error('fallback feed was not used: ' + JSON.stringify(fallback));
  if (fallback.version !== FALLBACK_VERSION) throw new Error('wrong fallback version: ' + fallback.version);
  if (fallback.feedSource !== 'release-asset') throw new Error('wrong fallback source: ' + fallback.feedSource);

  const fallbackDownloadEval = await fallbackClient.send('Runtime.evaluate', {
    expression: `(async () => await window.aether.update.download())()`,
    awaitPromise: true,
    returnByValue: true,
  });
  const fallbackDownload = fallbackDownloadEval.result.value;
  if (!fallbackDownload || fallbackDownload.state !== 'downloaded') {
    throw new Error('fallback asset download failed: ' + JSON.stringify(fallbackDownload));
  }
  if (fallbackBinaryHits !== 1) throw new Error(`fallback installer fetched ${fallbackBinaryHits} time(s)`);

  console.log('UPDATE_RESULT ' + JSON.stringify({
    ok: true,
    version: VERSION,
    checksum: sha256,
    states: value.eventStates,
    downloadedPath: value.downloadedPath,
    metadataHits,
    binaryHits,
    missingAsset: {
      state: missing.state,
      error: missing.error,
    },
    fallback: {
      version: fallback.version,
      source: fallback.feedSource,
      binaryHits: fallbackBinaryHits,
    },
    reopenedPrompt: {
      state: reopened.state,
      autoCheck: reopened.autoCheck,
      promptVisible: reopened.promptVisible,
      skippedVersion: reopened.skippedVersion,
    },
  }));

  await closeApp();
})().catch((error) => {
  console.log('UPDATE_RESULT ' + JSON.stringify({ ok: false, reason: String(error) }));
  process.exitCode = 1;
}).finally(() => {
  server.close();
  setTimeout(async () => {
    await closeApp();
    process.exit(process.exitCode || 0);
  }, 150);
});
