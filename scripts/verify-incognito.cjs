const { spawn, execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const PORT = 9341;
const root = path.join(__dirname, '..');
const electronBin = path.join(root, 'node_modules', '.bin', 'electron.cmd');
const tmp = process.env.TEMP || process.env.TMP || root;
const profile = path.join(tmp, 'aether-incognito-verify-profile');
const out = [];

function killProfileProcesses() {
  const ps = `Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*aether-incognito-verify-profile*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`;
  try {
    execSync(`powershell -NoProfile -Command "${ps}"`, { stdio: 'ignore' });
  } catch {}
}

const child = spawn(
  electronBin,
  ['.', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`],
  { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], shell: true, windowsHide: true }
);
child.stdout.on('data', (d) => out.push(String(d)));
child.stderr.on('data', (d) => out.push(String(d)));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getTarget() {
  for (let i = 0; i < 60; i += 1) {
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

function cdpErrors(events) {
  return events
    .filter((e) => e.method === 'Runtime.exceptionThrown' || (e.method === 'Log.entryAdded' && e.params.entry.level === 'error'))
    .map((e) =>
      e.method === 'Runtime.exceptionThrown'
        ? `exception: ${e.params.exceptionDetails.exception?.description || e.params.exceptionDetails.text}`
        : `log: ${e.params.entry.text}`
    )
    .filter((line) => !/net::ERR_|Failed to load resource|example\.com/i.test(line))
    .slice(0, 8);
}

(async () => {
  killProfileProcesses();
  try {
    fs.rmSync(profile, { recursive: true, force: true });
  } catch {}

  const target = await getTarget();
  if (!target) throw new Error('no devtools target');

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

  await sleep(1400);

  const baseline = await evaluate(`(async () => ({
    bridge: !!(window.aether && window.aether.incognito),
    state: await window.aether.incognito.state(),
    sound: window.__aetherIncognitoSoundCount || 0
  }))()`);

  const buttonClicked = await evaluate(`(() => {
    const button = [...document.querySelectorAll('button')].find((b) => (b.textContent || '').includes('Incognito'));
    if (!button) return false;
    button.click();
    return true;
  })()`);
  await sleep(650);

  const entered = await evaluate(`(async () => ({
    state: await window.aether.incognito.state(),
    tabs: await window.aether.tabs.list()
  }))()`);
  const privateTab = (entered.tabs.tabs || []).find((tab) => tab.isPrivate);

  const ui = await evaluate(`(() => {
    const shell = document.querySelector('.aether-shell');
    const overlay = document.querySelector('.incognito-overlay');
    const hat = document.querySelector('.incognito-hat');
    const glasses = document.querySelector('.incognito-glasses');
    const shh = document.querySelector('.incognito-shh');
    const badge = document.querySelector('.incognito-badge');
    const button = [...document.querySelectorAll('button')].find((b) => (b.textContent || '').includes('Incognito'));
    const text = document.body.innerText.replace(/\\s+/g, ' ');
    return {
      shellIncognito: shell ? shell.classList.contains('incognito-mode') : false,
      badge: !!badge,
      badgeText: badge ? badge.textContent.trim() : '',
      overlay: !!overlay,
      cue: overlay ? overlay.getAttribute('data-incognito-cue') : null,
      hatAnimation: hat ? getComputedStyle(hat).animationName : null,
      glassesAnimation: glasses ? getComputedStyle(glasses).animationName : null,
      shhText: shh ? shh.textContent.trim() : '',
      incognitoButton: !!button,
      header: text.includes('AETHER // INCOGNITO'),
      sound: window.__aetherIncognitoSoundCount || 0
    };
  })()`);

  const probeUrl = `https://example.com/?aetherIncognitoProbe=${Date.now()}`;
  if (!privateTab) throw new Error('no incognito tab after UI entrance');
  await evaluate(`window.aether.tabs.navigate(${JSON.stringify(privateTab.id)}, ${JSON.stringify(probeUrl)})`);
  await sleep(2600);

  const afterNav = await evaluate(`(async () => ({
    history: await window.aether.browser.getHistory(),
    context: await window.aether.ai.getPageContext(),
    state: await window.aether.incognito.state()
  }))()`);

  const soundBeforeShortcut = await evaluate(`window.__aetherIncognitoSoundCount || 0`);
  await evaluate(
    `window.dispatchEvent(new KeyboardEvent('keydown', { key: 'n', ctrlKey: true, shiftKey: true, bubbles: true })); true`
  );
  await sleep(550);

  const afterShortcut = await evaluate(`(async () => ({
    sound: window.__aetherIncognitoSoundCount || 0,
    state: await window.aether.incognito.state(),
    cue: document.querySelector('.incognito-overlay')?.getAttribute('data-incognito-cue') || null
  }))()`);

  const closed = await evaluate(`(async () => window.aether.incognito.closeAll())()`);
  await sleep(650);

  const afterClose = await evaluate(`(async () => ({
    state: await window.aether.incognito.state(),
    badge: !!document.querySelector('.incognito-badge'),
    shellIncognito: document.querySelector('.aether-shell')?.classList.contains('incognito-mode') || false,
    history: await window.aether.browser.getHistory()
  }))()`);

  const historyHasProbe = (list) => JSON.stringify(list || []).includes('aetherIncognitoProbe');
  const errors = cdpErrors(c.events);

  const checks = {
    baselineBridge: baseline.bridge === true,
    baselineInactive: baseline.state.active === false && baseline.state.count === 0,
    baselinePartition: baseline.state.partition === 'aether-incognito',
    uiEntrance: buttonClicked === true && entered.state.active === true && entered.state.count >= 1,
    enteredPartition: entered.state.partition === 'aether-incognito',
    shellMode: ui.shellIncognito === true,
    badge: ui.badge === true && ui.badgeText.includes('Incognito'),
    overlay: ui.overlay === true && Boolean(ui.cue),
    hatAnimation: ui.hatAnimation === 'incognitoHatDrop',
    glassesAnimation: ui.glassesAnimation === 'incognitoGlassesIn',
    shh: ui.shhText === 'SHH',
    button: ui.incognitoButton === true,
    header: ui.header === true,
    buttonSound: ui.sound > baseline.sound,
    activePrivate: afterNav.state.active === true,
    redactedContext:
      afterNav.context.isPrivate === true &&
      afterNav.context.url === 'private://redacted' &&
      afterNav.context.readableText === '',
    noHistoryLeak: historyHasProbe(afterNav.history) === false,
    shortcutSound: afterShortcut.sound > soundBeforeShortcut,
    shortcutTab: afterShortcut.state.count > entered.state.count,
    shortcutCue: afterShortcut.cue !== ui.cue,
    closedAll: closed.closed >= 2 && closed.active === false && closed.count === 0,
    restoredUi: afterClose.state.active === false && afterClose.state.count === 0 && afterClose.badge === false && afterClose.shellIncognito === false,
    historyStillClean: historyHasProbe(afterClose.history) === false,
    noErrors: errors.length === 0,
  };

  const ok = Object.values(checks).every(Boolean);

  console.log(
    'INCOGNITO_RESULT ' +
      JSON.stringify(
        {
          ok,
          checks,
          baseline,
          buttonClicked,
          entered: {
            state: entered.state,
            privateTabId: privateTab ? privateTab.id : null,
          },
          ui,
          probeUrl,
          afterNav: {
            state: afterNav.state,
            context: afterNav.context,
            historyHasProbe: historyHasProbe(afterNav.history),
            historyCount: (afterNav.history || []).length,
          },
          afterShortcut,
          closed,
          afterClose: {
            state: afterClose.state,
            badge: afterClose.badge,
            shellIncognito: afterClose.shellIncognito,
            historyHasProbe: historyHasProbe(afterClose.history),
          },
          errors,
        },
        null,
        2
      )
  );

  ws.close();
  killProfileProcesses();
  try {
    execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: 'ignore' });
  } catch {}
  process.exit(ok ? 0 : 1);
})().catch((err) => {
  console.log('INCOGNITO_RESULT ' + JSON.stringify({ ok: false, reason: String(err), log: out.join('').slice(-2000) }));
  killProfileProcesses();
  try {
    execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: 'ignore' });
  } catch {}
  process.exit(1);
});
