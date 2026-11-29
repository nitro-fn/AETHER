// End-to-end verification for the Aether self-updater.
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
const INSTALLER_NAME = `Aether-Setup-${VERSION}.exe`;
const root = path.join(__dirname, '..');
const electronBin = path.join(root, 'node_modules', '.bin', 'electron.cmd');
const userData = path.join(process.env.TEMP || os.tmpdir(), 'aether-update-verify-userdata');
const payload = Buffer.from('AETHER UPDATE VERIFICATION PAYLOAD');
const sha256 = crypto.createHash('sha256').update(payload).digest('hex');

const feed = {
  tag_name: `v${VERSION}`,
  name: `AETHER ${VERSION} Verification Build`,
  body: 'Local updater verification release.',
  published_at: new Date().toISOString(),
  assets: [
    {
      name: INSTALLER_NAME,
      url: `http://127.0.0.1:${FEED_PORT}/${INSTALLER_NAME}`,
      size: payload.length,
      digest: `sha256:${sha256}`,
    },
  ],
};

const server = http.createServer((req, res) => {
  if (req.url === '/feed.json') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(feed));
    return;
  }
  if (req.url === `/${INSTALLER_NAME}`) {
    res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': payload.length });
    res.end(payload);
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

(async () => {
  fs.rmSync(userData, { recursive: true, force: true });
  fs.mkdirSync(userData, { recursive: true });
  await listen();

  child = spawn(electronBin, ['.', `--remote-debugging-port=${PORT}`, `--user-data-dir="${userData}"`], {
    cwd: root,
    shell: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env,
      AETHER_UPDATE_FEED_URL: `http://127.0.0.1:${FEED_PORT}/feed.json`,
      AETHER_UPDATE_AUTO_CHECK: '0',
    },
  });
  const logs = [];
  child.stdout.on('data', (chunk) => logs.push(String(chunk)));
  child.stderr.on('data', (chunk) => logs.push(String(chunk)));

  const target = await getTarget();
  if (!target) throw new Error('no devtools target. ' + logs.join('').slice(-1200));

  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });
  const client = cdp(ws);
  await client.send('Runtime.enable');

  const result = await client.send('Runtime.evaluate', {
    expression: `(async () => {
      const api = window.aether && window.aether.update;
      if (!api) return { ok: false, reason: 'missing update bridge' };
      window.__updateEvents = [];
      const off = api.onStateChange((status) => window.__updateEvents.push(status.state));
      const initial = await api.status();
      const checked = await api.check();
      await new Promise((resolve) => setTimeout(resolve, 300));
      const text = () => document.body.innerText.replace(/\\s+/g, ' ');
      const labels = () => [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim());
      const promptUi = {
        visible: text().includes('AETHER ${VERSION} is ready'),
        ignore: labels().includes('Ignore'),
        updateNow: labels().includes('Update now'),
      };
      const ignoreButton = [...document.querySelectorAll('button')]
        .find((b) => (b.textContent || '').trim() === 'Ignore');
      if (ignoreButton) ignoreButton.click();
      await new Promise((resolve) => setTimeout(resolve, 150));
      const afterIgnoreVisible = text().includes('AETHER ${VERSION} is ready');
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
  if (!value.promptUi || !value.promptUi.visible || !value.promptUi.ignore || !value.promptUi.updateNow) {
    throw new Error('startup update notification missing: ' + JSON.stringify(value.promptUi));
  }
  if (value.afterIgnoreVisible) throw new Error('Ignore did not dismiss the notification');
  if (value.statusAfterIgnoreSkipped) throw new Error('Ignore persisted a skipped version: ' + value.statusAfterIgnoreSkipped);
  if (value.downloadState !== 'downloaded') throw new Error('download failed: ' + JSON.stringify(value));
  if (value.downloadProgress !== 100) throw new Error('download progress did not reach 100');
  if (!value.downloadedPath) throw new Error('downloaded path missing');
  if (!value.eventStates.includes('checking') || !value.eventStates.includes('downloading') || !value.eventStates.includes('downloaded')) {
    throw new Error('missing update state events: ' + JSON.stringify(value.eventStates));
  }
  if (!fs.existsSync(value.downloadedPath)) throw new Error('downloaded installer missing before discard');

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

  console.log('UPDATE_RESULT ' + JSON.stringify({
    ok: true,
    version: VERSION,
    checksum: sha256,
    states: value.eventStates,
    downloadedPath: value.downloadedPath,
  }));

  ws.close();
})().catch((error) => {
  console.log('UPDATE_RESULT ' + JSON.stringify({ ok: false, reason: String(error) }));
  process.exitCode = 1;
}).finally(() => {
  try { if (child && child.pid) execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: 'ignore' }); } catch { }
  server.close();
  setTimeout(() => process.exit(process.exitCode || 0), 150);
});
