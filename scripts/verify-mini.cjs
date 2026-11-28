const { spawn, execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const PORT = 9338;
const root = path.join(__dirname, '..');
const electronBin = path.join(root, 'node_modules', '.bin', 'electron.cmd');
const tmp = process.env.TEMP || process.env.TMP || root;
const profile = path.join(tmp, 'aether-mini-verify-profile');
const out = [];

const child = spawn(
  electronBin,
  ['.', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`],
  {
    cwd: root,
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: true,
  }
);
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

(async () => {
  const target = await getTarget();
  if (!target) {
    console.log(
      'MINI_RESULT ' + JSON.stringify({ ok: false, reason: 'no devtools target', log: out.join('').slice(-2000) })
    );
    throw new Error('no devtools target');
  }

  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });

  const c = cdp(ws);
  await c.send('Runtime.enable');
  await c.send('Log.enable');
  await c.send('Page.enable');

  const evaluate = async (expression) => {
    const res = await c.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
    }
    return res.result.value;
  };

  await sleep(1200);

  await evaluate(`window.aether.transparency.setMode({ enabled: true, opacity: 0.5, material: 'none' })`);
  await sleep(400);
  const baseline = await evaluate(`window.aether.transparency.getState()`);

  const tabList = await evaluate(`window.aether.tabs.list()`);
  const tab = (tabList.tabs || []).find((t) => String(t.url).startsWith('aether://newtab')) || (tabList.tabs || [])[0];
  if (!tab) throw new Error('no tab available for mini-player verification');

  await evaluate(`window.aether.tabs.navigate(${JSON.stringify(tab.id)}, 'https://www.youtube.com/watch?v=dQw4w9WgXcQ')`);
  await sleep(700);

  const videoOpacity = await evaluate(`window.aether.transparency.getState()`);

  const opened = await evaluate(`window.aether.miniPlayer.open('https://www.youtube.com/watch?v=dQw4w9WgXcQ')`);
  const pinnedAfterToggle = await evaluate(`window.aether.miniPlayer.togglePin()`);
  const stateAfterToggle = await evaluate(`window.aether.miniPlayer.state()`);

  await sleep(1400);
  const allTargets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const miniTarget = allTargets.find((t) => String(t.url).includes('/embed/'));
  let miniUi = null;
  if (miniTarget) {
    const mws = new WebSocket(miniTarget.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      mws.addEventListener('open', resolve, { once: true });
      mws.addEventListener('error', reject, { once: true });
    });
    const mc = cdp(mws);
    await mc.send('Runtime.enable');
    const miniRes = await mc.send('Runtime.evaluate', {
      expression: `(() => {
        const bar = document.getElementById('aether-mini-bar');
        const rootBg = getComputedStyle(document.body).backgroundColor;
        return {
          bar: !!bar,
          buttons: bar ? bar.querySelectorAll('button').length : 0,
          pinLabel: bar ? (bar.querySelector('[data-aether="pin"]') || {}).textContent : '',
          rootBg,
          bridge: typeof window.aetherMini,
          href: location.href,
        };
      })()`,
      returnByValue: true,
    });
    miniUi = miniRes.result.value;
    mws.close();
  }

  await evaluate(`window.aether.tabs.navigate(${JSON.stringify(tab.id)}, 'aether://newtab')`);
  await sleep(600);
  const restoredOpacity = await evaluate(`window.aether.transparency.getState()`);

  await evaluate(`window.aether.miniPlayer.close()`);
  const closedState = await evaluate(`window.aether.miniPlayer.state()`);

  const ui = await evaluate(`(() => {
    const text = document.body.innerText.replace(/\\s+/g, ' ');
    return {
      miniButton: [...document.querySelectorAll('button')].some((b) => (b.title || '').includes('Mini Player')),
      available: [...document.querySelectorAll('button')].some((b) => (b.title || '').includes('Open a YouTube video')),
      textSample: text.slice(0, 320)
    };
  })()`);

  const shot = await c.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(root, 'mini-player-live.png'), Buffer.from(shot.data, 'base64'));

  const cdpErrors = c.events
    .filter((e) => e.method === 'Runtime.exceptionThrown' || (e.method === 'Log.entryAdded' && e.params.entry.level === 'error'))
    .map((e) =>
      e.method === 'Runtime.exceptionThrown'
        ? `exception: ${e.params.exceptionDetails.exception?.description || e.params.exceptionDetails.text}`
        : `log: ${e.params.entry.text}`
    )
    .filter((line) => !/net::ERR_|youtube\.com|Failed to load resource/i.test(line))
    .slice(0, 8);

  const ok =
    Math.abs(baseline.effectiveOpacity - 0.5) < 0.02 &&
    baseline.opaqueContent === false &&
    videoOpacity.opaqueContent === true &&
    videoOpacity.effectiveOpacity === 1 &&
    restoredOpacity.opaqueContent === false &&
    Math.abs(restoredOpacity.effectiveOpacity - 0.5) < 0.02 &&
    opened.open === true &&
    opened.videoId === 'dQw4w9WgXcQ' &&
    opened.pinned === true &&
    pinnedAfterToggle === false &&
    stateAfterToggle.pinned === false &&
    closedState.open === false &&
    miniUi &&
    miniUi.bar === true &&
    miniUi.buttons === 4 &&
    miniUi.pinLabel === 'PIN' &&
    miniUi.rootBg === 'rgb(0, 0, 0)' &&
    ui.miniButton === true &&
    cdpErrors.length === 0;

  console.log(
    'MINI_RESULT ' +
      JSON.stringify(
        {
          ok,
          baseline,
          videoOpacity,
          restoredOpacity,
          opened,
          pinnedAfterToggle,
          stateAfterToggle,
          miniUi,
          miniTargets: allTargets.map((t) => ({ title: t.title, url: String(t.url).slice(0, 120) })),
          closedState,
          ui,
          cdpErrors,
        },
        null,
        2
      )
  );

  ws.close();
  try { execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: 'ignore' }); } catch {}
  process.exit(ok ? 0 : 1);
})().catch((err) => {
  console.log('MINI_RESULT ' + JSON.stringify({ ok: false, reason: String(err), log: out.join('').slice(-2000) }));
  try { execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: 'ignore' }); } catch {}
  process.exit(1);
});
