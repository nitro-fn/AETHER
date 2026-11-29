const { spawn, execSync } = require('child_process');
const path = require('path');

const PORT = 9333;
const root = path.join(__dirname, '..');
const electronBin = path.join(root, 'node_modules', '.bin', 'electron.cmd');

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
  for (let i = 0; i < 30; i += 1) {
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
    console.log('VERIFY_RESULT ' + JSON.stringify({ ok: false, reason: 'no devtools target', log: out.join('').slice(-1500) }));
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
  const cold = process.argv.includes('cold');
  if (!cold) {
    await c.send('Page.addScriptToEvaluateOnNewDocument', { source: HOOK });
    await c.send('Page.reload', { ignoreCache: true });
    await sleep(4000);
  } else {
    await sleep(4000);
  }

  const evalRes = await c.send('Runtime.evaluate', {
    expression: `(() => {
      const shell = document.querySelector('.aether-shell');
      const topbar = document.querySelector('.drag-region');
      const pills = [...document.querySelectorAll('button')].filter((b) => /^(ET|PT|CT|MT|Any)$/.test((b.textContent || '').trim()));
      return {
        theme: document.documentElement.getAttribute('data-theme'),
        bodyColor: getComputedStyle(document.body).color,
        shellBg: shell ? getComputedStyle(shell).backgroundColor : null,
        rootChildren: document.getElementById('root')?.children.length ?? -1,
        textLen: document.body.innerText.length,
        text: document.body.innerText.replace(/\\s+/g, ' ').slice(0, 260),
        tabsRendered: document.querySelectorAll('.animate-tab').length,
        timezonePills: pills.length,
        calendarGridCells: document.querySelectorAll('[style*="grid-template-columns"] > div').length,
        topbarDrag: topbar ? getComputedStyle(topbar).webkitAppRegion : 'no-topbar',
        hasAetherApi: !!window.aether,
        errors: window.__smokeErrors || [],
      };
    })()`,
    returnByValue: true,
  });

  const cdpErrors = c.events
    .filter((e) => e.method === 'Runtime.exceptionThrown' || (e.method === 'Log.entryAdded' && e.params.entry.level === 'error'))
    .map((e) =>
      e.method === 'Runtime.exceptionThrown'
        ? `exception: ${e.params.exceptionDetails.exception?.description || e.params.exceptionDetails.text}`
        : `log: ${e.params.entry.text}`
    )
    .slice(0, 6);

  const themeRes = await c.send('Runtime.evaluate', {
    expression: `(async () => {
      const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      const initial = await window.aether.browser.getSettings();
      await window.aether.browser.updateSettings({ theme: 'dark', accentColor: '#7FB3FF', backgroundColor: '#101820' });
      await wait(300);
      const rootStyle = getComputedStyle(document.documentElement);
      const shell = document.querySelector('.aether-shell');
      const result = {
        accent: rootStyle.getPropertyValue('--accent-warm').trim().toLowerCase(),
        canvas: rootStyle.getPropertyValue('--bg-canvas').trim().toLowerCase(),
        shellBg: shell ? getComputedStyle(shell).backgroundColor : null,
        textColor: getComputedStyle(document.body).color,
      };
      await window.aether.browser.updateSettings({
        theme: initial.theme || 'dark',
        accentColor: initial.accentColor || '',
        backgroundColor: initial.backgroundColor || '',
      });
      await wait(200);
      return result;
    })()`,
    awaitPromise: true,
    returnByValue: true,
  });
  if (themeRes.exceptionDetails) {
    throw new Error(themeRes.exceptionDetails.exception?.description || themeRes.exceptionDetails.text);
  }
  const themeValue = themeRes.result.value;
  const themeOk =
    themeValue.accent === '#7fb3ff' &&
    themeValue.canvas === '#101820' &&
    themeValue.shellBg === 'rgba(16, 24, 32, 0.72)' &&
    themeValue.textColor === 'rgb(232, 231, 226)';

  const shot = await c.send('Page.captureScreenshot', { format: 'png' });
  require('fs').writeFileSync(path.join(root, 'smoke-live.png'), Buffer.from(shot.data, 'base64'));

  console.log('VERIFY_RESULT ' + JSON.stringify({
    ok: !evalRes.exceptionDetails && (evalRes.result.value.errors || []).length === 0 && cdpErrors.length === 0 && themeOk,
    value: evalRes.result.value,
    themeCheck: { ...themeValue, ok: themeOk },
    cdpErrors,
  }));

  ws.close();
  try { execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: 'ignore' }); } catch {}
  process.exit(0);
})().catch((err) => {
  console.log('VERIFY_RESULT ' + JSON.stringify({ ok: false, reason: String(err), log: out.join('').slice(-1500) }));
  try { execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: 'ignore' }); } catch {}
  process.exit(1);
});
