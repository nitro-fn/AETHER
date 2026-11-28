const { spawn, execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const PORT = 9334;
const root = path.join(__dirname, '..');
const electronBin = path.join(root, 'node_modules', '.bin', 'electron.cmd');
const tmp = process.env.TEMP || process.env.TMP || root;

// Fixture page: its subresources point at domains the shield blocks.
const fixture = path.join(tmp, 'aegis-fixture.html');
fs.writeFileSync(
  fixture,
  `<!doctype html><html><head><title>Aegis fixture</title></head><body>
   <img src="https://doubleclick.net/ad_300x250.png">
   <img src="https://googlesyndication.com/pagead/pixel.png">
   <script src="https://google-analytics.com/analytics.js"></script>
   <script src="https://static.hotjar.com/c/hotjar.js"></script>
   <script src="https://coinhive.com/lib/miner.js"></script>
   <p>fixture</p></body></html>`,
  'utf8'
);

const child = spawn(electronBin, ['.', `--remote-debugging-port=${PORT}`], {
  cwd: root,
  stdio: ['ignore', 'pipe', 'pipe'],
  shell: true,
});
const out = [];
child.stdout.on('data', (d) => out.push(String(d)));
child.stderr.on('data', (d) => out.push(String(d)));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getTarget() {
  for (let i = 0; i < 40; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const list = await res.json();
      const page = list.find((t) => t.type === 'page' && String(t.url).includes('dist/index.html'));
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

const HOOK = `(() => {
  window.__smokeErrors = [];
  window.addEventListener('error', (e) => {
    window.__smokeErrors.push('error: ' + (e.message || '') + ' @ ' + (e.filename || '') + ':' + (e.lineno || 0));
  });
  window.addEventListener('unhandledrejection', (e) => {
    window.__smokeErrors.push('rejection: ' + String(e.reason && (e.reason.stack || e.reason.message || e.reason)));
  });
  const origError = console.error;
  console.error = (...args) => {
    window.__smokeErrors.push('console.error: ' + args.map((a) => (a && a.stack ? a.stack : String(a))).join(' ').slice(0, 600));
    origError.apply(console, args);
  };
})();`;

(async () => {
  const target = await getTarget();
  if (!target) {
    console.log('SHIELD_RESULT ' + JSON.stringify({ ok: false, reason: 'no devtools target', log: out.join('').slice(-2000) }));
    try { execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: 'ignore' }); } catch {}
    process.exit(1);
  }

  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r, j) => {
    ws.addEventListener('open', r, { once: true });
    ws.addEventListener('error', j, { once: true });
  });

  const c = cdp(ws);
  await c.send('Runtime.enable');
  await c.send('Log.enable');
  await c.send('Page.enable');
  await c.send('Page.addScriptToEvaluateOnNewDocument', { source: HOOK });
  await c.send('Page.reload', { ignoreCache: true });
  await sleep(3500);

  const evaluate = async (expression) => {
    const res = await c.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (res.exceptionDetails) throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
    return res.result.value;
  };

  // 1. Engine state through the preload bridge.
  const initialState = await evaluate(`window.aether.adblock.getState()`);

  // 2. Drive real subresource requests at blocked domains.
  const fixtureUrl = 'file:///' + fixture.replace(/\\/g, '/');
  await evaluate(`window.aether.tabs.create({ url: ${JSON.stringify(fixtureUrl)} })`);
  await sleep(3500);

  const afterFixture = await evaluate(`window.aether.adblock.getState()`);

  // 3. Exercise the control surface (level, category, allowlist) and restore defaults.
  const controls = await evaluate(`(async () => {
    const a = window.aether.adblock;
    const strict = await a.setLevel('strict');
    const catOff = await a.setCategory('annoyances', false);
    const added = await a.addSite('example.com');
    const toggled = await a.toggleSite('example.com');
    const removed = await a.removeSite('example.com');
    const catBack = await a.setCategory('annoyances', true);
    const balanced = await a.setLevel('balanced');
    return {
      strictLevel: strict.level,
      categoryOff: catOff.categories.annoyances,
      addedHas: added.allowlist.includes('example.com'),
      toggleRemoved: toggled.allowlist.includes('example.com') === false,
      removedHas: removed.allowlist.includes('example.com'),
      categoryBack: catBack.categories.annoyances,
      finalLevel: balanced.level,
    };
  })()`);

  // 3. Open the shield UI in the active tab.
  const tabs = await evaluate(`window.aether.tabs.list()`);
  const list = tabs.tabs || tabs;
  const fixtureTab = (list || []).find((t) => String(t.url).startsWith('file:///')) || (list || [])[0];
  if (fixtureTab) {
    await evaluate(`window.aether.tabs.navigate(${JSON.stringify(fixtureTab.id)}, 'aether://adblock')`);
  }
  await sleep(1800);

  const ui = await evaluate(`(() => {
    const cards = document.querySelectorAll('.premium-card').length;
    const switches = document.querySelectorAll('.premium-switch').length;
    const segButtons = [...document.querySelectorAll('.premium-seg button')].map((b) => (b.textContent || '').trim());
    const text = document.body.innerText.replace(/\\s+/g, ' ');
    return {
      shieldPage: text.includes('Silent protection'),
      cards,
      switches,
      segButtons,
      feedRows: document.querySelectorAll('.premium-card') .length ? text.length : 0,
      blockedLabel: /Blocked this session/i.test(text),
      hasReset: /Reset statistics/i.test(text),
      textSample: text.slice(0, 420),
      errors: window.__smokeErrors || [],
    };
  })()`);

  const shot = await c.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(root, 'shield-live.png'), Buffer.from(shot.data, 'base64'));

  // Second capture: lower half of the shield page (feed, exemptions, footer).
  await evaluate(`(() => {
    const candidates = [...document.querySelectorAll('div')].filter((d) => {
      const s = getComputedStyle(d);
      return (s.overflowY === 'auto' || s.overflowY === 'scroll') && d.scrollHeight - d.clientHeight > 40;
    });
    candidates.sort((a, b) => (b.scrollHeight - b.clientHeight) - (a.scrollHeight - a.clientHeight));
    const target = candidates[0];
    if (target) target.scrollTop = target.scrollHeight;
    return target ? { sh: target.scrollHeight, ch: target.clientHeight, top: target.scrollTop } : null;
  })()`);
  await sleep(600);
  const shot2 = await c.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(root, 'shield-live-bottom.png'), Buffer.from(shot2.data, 'base64'));

  const cdpErrors = c.events
    .filter((e) => e.method === 'Runtime.exceptionThrown' || (e.method === 'Log.entryAdded' && e.params.entry.level === 'error'))
    .map((e) =>
      e.method === 'Runtime.exceptionThrown'
        ? `exception: ${e.params.exceptionDetails.exception?.description || e.params.exceptionDetails.text}`
        : `log: ${e.params.entry.text}`
    )
    .slice(0, 8);

  const payload = {
    ok: true,
    engine: {
      engine: initialState.engine,
      version: initialState.version,
      enabled: initialState.enabled,
      level: initialState.level,
      rules: initialState.ruleCounts,
      totalRules:
        initialState.ruleCounts.ads +
        initialState.ruleCounts.trackers +
        initialState.ruleCounts.annoyances +
        initialState.ruleCounts.malware +
        initialState.ruleCounts.telemetry,
    },
    blocked: {
      session: afterFixture.stats.sessionBlocked,
      total: afterFixture.stats.totalBlocked,
      bytes: afterFixture.stats.dataSavedBytes,
      byCategory: afterFixture.stats.byCategory,
      recent: (afterFixture.recent || []).slice(0, 6).map((r) => ({
        host: r.targetHost,
        category: r.category,
        type: r.resourceType,
        rule: r.rule,
      })),
    },
    controls,
    ui,
    cdpErrors,
  };

  console.log('SHIELD_RESULT ' + JSON.stringify(payload));

  ws.close();
  try { execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: 'ignore' }); } catch {}
  process.exit(0);
})().catch((err) => {
  console.log('SHIELD_RESULT ' + JSON.stringify({ ok: false, reason: String(err), log: out.join('').slice(-2000) }));
  try { execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: 'ignore' }); } catch {}
  process.exit(1);
});
