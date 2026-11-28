const { spawn, execSync } = require('child_process');
const path = require('path');
const http = require('http');
const fs = require('fs');

const CDP_PORT = 9335;
const root = path.join(__dirname, '..');
const electronBin = path.join(root, 'node_modules', '.bin', 'electron.cmd');

const PAGE = `<!doctype html><html><head><title>cosmetic fixture</title>
<style>
  .adsbygoogle { display:block; width:120px; height:40px; background:#333; }
  #div-gpt-ad-1 { display:block; width:120px; height:40px; background:#444; }
  .kept { display:block; width:120px; height:40px; background:#555; }
</style></head><body>
  <div class="adsbygoogle" id="ad1">ad one</div>
  <div id="div-gpt-ad-1">ad two</div>
  <div class="kept" id="kept">legit content</div>
  <img src="https://doubleclick.net/ad.png">
</body></html>`;

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html' });
  res.end(PAGE);
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function cdp(ws) {
  let nextId = 1;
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
      const id = nextId++;
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        ws.send(JSON.stringify({ id, method, params }));
      });
    },
  };
}

async function connect(url) {
  const ws = new WebSocket(url);
  await new Promise((r, j) => {
    ws.addEventListener('open', r, { once: true });
    ws.addEventListener('error', j, { once: true });
  });
  return cdp(ws);
}

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const pageUrl = `http://127.0.0.1:${port}/`;

  const child = spawn(electronBin, ['.', `--remote-debugging-port=${CDP_PORT}`], {
    cwd: root,
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: true,
  });
  const out = [];
  child.stdout.on('data', (d) => out.push(String(d)));
  child.stderr.on('data', (d) => out.push(String(d)));

  let shellTarget = null;
  for (let i = 0; i < 40 && !shellTarget; i += 1) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json();
      shellTarget = list.find((t) => t.type === 'page' && String(t.url).includes('dist/index.html'));
    } catch {}
    if (!shellTarget) await sleep(500);
  }
  if (!shellTarget) throw new Error('no shell target');

  const shell = await connect(shellTarget.webSocketDebuggerUrl);
  await shell.send('Runtime.enable');
  await sleep(2500);

  const created = await shell.send('Runtime.evaluate', {
    expression: `window.aether.tabs.create({ url: ${JSON.stringify(pageUrl)} })`,
    returnByValue: true,
    awaitPromise: true,
  });
  const tab = created.result.value;

  // Wait for the WebContentsView target to appear and load.
  let pageTarget = null;
  for (let i = 0; i < 40 && !pageTarget; i += 1) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json();
      pageTarget = list.find((t) => t.type === 'page' && String(t.url).startsWith(pageUrl));
    } catch {}
    if (!pageTarget) await sleep(400);
  }
  if (!pageTarget) throw new Error('no page target for fixture');

  const page = await connect(pageTarget.webSocketDebuggerUrl);
  await page.send('Runtime.enable');
  await sleep(1800);

  const probe = await page.send('Runtime.evaluate', {
    expression: `(() => {
      const disp = (id) => {
        const el = document.getElementById(id);
        return el ? getComputedStyle(el).display : 'missing';
      };
      return {
        adsbygoogle: disp('ad1'),
        gptSlot: disp('div-gpt-ad-1'),
        legit: disp('kept'),
        images: [...document.images].map((i) => ({ src: i.src, complete: i.complete, w: i.naturalWidth })),
      };
    })()`,
    returnByValue: true,
  });

  const stats = await shell.send('Runtime.evaluate', {
    expression: `window.aether.adblock.getState()`,
    returnByValue: true,
    awaitPromise: true,
  });

  // Allowlisted pass: pause filtering for this host, reload, expect the ads back.
  await shell.send('Runtime.evaluate', {
    expression: `window.aether.adblock.addSite('127.0.0.1')`,
    returnByValue: true,
    awaitPromise: true,
  });
  await page.send('Page.enable');
  await page.send('Page.reload', { ignoreCache: true });
  await sleep(1800);
  const probePaused = await page.send('Runtime.evaluate', {
    expression: `(() => {
      const disp = (id) => {
        const el = document.getElementById(id);
        return el ? getComputedStyle(el).display : 'missing';
      };
      return { adsbygoogle: disp('ad1'), gptSlot: disp('div-gpt-ad-1'), legit: disp('kept') };
    })()`,
    returnByValue: true,
  });
  const statsPaused = await shell.send('Runtime.evaluate', {
    expression: `window.aether.adblock.getState()`,
    returnByValue: true,
    awaitPromise: true,
  });
  await shell.send('Runtime.evaluate', {
    expression: `window.aether.adblock.removeSite('127.0.0.1')`,
    returnByValue: true,
    awaitPromise: true,
  });

  console.log(
    'COSMETIC_RESULT ' +
      JSON.stringify({
        ok: true,
        tab: tab && { id: tab.id, url: tab.url },
        page: probe.result.value,
        sessionBlocked: stats.result.value.stats.sessionBlocked,
        recent: (stats.result.value.recent || []).slice(0, 3).map((r) => ({ host: r.targetHost, cat: r.category })),
        paused: {
          page: probePaused.result.value,
          sessionBlocked: statsPaused.result.value.stats.sessionBlocked,
          allowlisted: statsPaused.result.value.allowlist.includes('127.0.0.1'),
        },
      })
  );

  try { execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: 'ignore' }); } catch {}
  server.close();
  process.exit(0);
})().catch((err) => {
  console.log('COSMETIC_RESULT ' + JSON.stringify({ ok: false, reason: String(err) }));
  try { execSync(`taskkill /PID ${process.pid} /T /F`, { stdio: 'ignore' }); } catch {}
  server.close();
  process.exit(1);
});
