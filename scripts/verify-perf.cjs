const { spawn, execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const FIRST_PORT = 9339;
const RESTART_PORT = 9340;
const root = path.join(__dirname, '..');
const electronBin = path.join(root, 'node_modules', '.bin', 'electron.cmd');
const tmp = process.env.TEMP || process.env.TMP || root;
const profile = path.join(tmp, 'aether-perf-verify-profile');
const out = [];

function killProfileProcesses() {
  const ps = `Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*aether-perf-verify-profile*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`;
  try {
    execSync(`powershell -NoProfile -Command "${ps}"`, { stdio: 'ignore' });
  } catch {}
}

function launch(port) {
  const child = spawn(
    electronBin,
    ['.', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`],
    { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], shell: true, windowsHide: true }
  );
  child.stdout.on('data', (d) => out.push(String(d)));
  child.stderr.on('data', (d) => out.push(String(d)));
  return child;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function findPage(port) {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/json/list`);
    const list = await res.json();
    return list.find((t) => t.type === 'page' && String(t.url).includes('dist/index.html')) || null;
  } catch {
    return null;
  }
}

async function waitForPage(port, timeoutMs = 30000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const page = await findPage(port);
    if (page && page.webSocketDebuggerUrl) return page;
    await sleep(400);
  }
  return null;
}

async function connect(url) {
  const ws = new WebSocket(url);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });
  let nextId = 1;
  const pending = new Map();
  const events = [];
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve: ok, reject: fail } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) fail(new Error(JSON.stringify(msg.error)));
      else ok(msg.result);
      return;
    }
    if (msg.method) events.push(msg);
  });
  return {
    ws,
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

async function preparePage(c) {
  await c.send('Runtime.enable');
  await c.send('Log.enable');
  await c.send('Page.enable');
}

async function evaluate(c, expression) {
  const res = await c.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (res.exceptionDetails) {
    throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
  }
  return res.result.value;
}

function cdpErrors(events) {
  return events
    .filter((e) => e.method === 'Runtime.exceptionThrown' || (e.method === 'Log.entryAdded' && e.params.entry.level === 'error'))
    .map((e) =>
      e.method === 'Runtime.exceptionThrown'
        ? `exception: ${e.params.exceptionDetails.exception?.description || e.params.exceptionDetails.text}`
        : `log: ${e.params.entry.text}`
    )
    .filter((line) => !/net::ERR_|Failed to load resource/i.test(line))
    .slice(0, 8);
}

(async () => {
  killProfileProcesses();
  try {
    fs.rmSync(profile, { recursive: true, force: true });
  } catch {}

  const firstChild = launch(FIRST_PORT);
  const initialTarget = await waitForPage(FIRST_PORT);
  if (!initialTarget) throw new Error('no initial devtools target');
  const initial = await connect(initialTarget.webSocketDebuggerUrl);
  await preparePage(initial);
  await sleep(900);

  const before = await evaluate(
    initial,
    `(async () => ({
      status: await window.aether.performance.status(),
      settings: await window.aether.browser.getSettings()
    }))()`
  );

  // Capture the applied profile inside one evaluation: the app exits shortly
  // after the optimizer IPC reply so it can cold-restart with new switches.
  const applied = await evaluate(
    initial,
    `(async () => {
      const result = await window.aether.performance.optimize();
      const status = await window.aether.performance.status();
      const settings = await window.aether.browser.getSettings();
      return { result, status, settings };
    })()`
  );

  await sleep(1200);
  killProfileProcesses();
  try {
    execSync(`taskkill /PID ${firstChild.pid} /T /F`, { stdio: 'ignore' });
  } catch {}

  // Cold launch with the persisted profile to verify the real startup path.
  const restartChild = launch(RESTART_PORT);
  const restartTarget = await waitForPage(RESTART_PORT);
  if (!restartTarget) throw new Error('no devtools target after optimizer restart');
  const restarted = await connect(restartTarget.webSocketDebuggerUrl);
  await preparePage(restarted);
  await sleep(700);

  const after = await evaluate(
    restarted,
    `(async () => ({
      status: await window.aether.performance.status(),
      settings: await window.aether.browser.getSettings(),
      transparency: await window.aether.transparency.getState(),
      search: await window.aether.search.config()
    }))()`
  );

  let commandLine = [];
  try {
    const ps = `Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'electron.exe' -and $_.CommandLine -like '*aether-perf-verify-profile*' } | Select-Object -ExpandProperty CommandLine | ConvertTo-Json -Compress`;
    const raw = execSync(`powershell -NoProfile -Command "${ps}"`, { encoding: 'utf8' });
    const lines = JSON.parse(raw.trim() || '[]');
    const flat = Array.isArray(lines) ? lines : [lines];
    commandLine = flat.flatMap((line) =>
      String(line)
        .match(/(?:[^\s"]+|"[^"]*")+/g)
        .map((token) => token.replace(/^"|"$/g, ''))
    );
  } catch (err) {
    commandLine = [`command-line probe failed: ${String(err)}`];
  }

  const requiredSwitches = [
    'disable-background-networking',
    'disable-component-update',
    'disable-domain-reliability',
    'disable-sync',
    'disable-breakpad',
  ];
  const activeSwitchNames = (after.status.activeSwitches || [])
    .filter((entry) => entry.active)
    .map((entry) => entry.name);
  const missingSwitches = requiredSwitches.filter((flag) => !activeSwitchNames.includes(flag));
  const hasFeatureSwitches = commandLine.some((arg) => arg.includes('--enable-features=CalculateNativeWinOcclusion'));
  const hasDisabledFeatures = commandLine.some((arg) => arg.startsWith('--disable-features='));
  const errors = [...cdpErrors(initial.events), ...cdpErrors(restarted.events)];

  const ok =
    before.status.enabled === false &&
    before.settings.performanceMode === false &&
    applied.result.ok === true &&
    applied.result.restarting === true &&
    applied.status.enabled === true &&
    applied.settings.performanceMode === true &&
    after.status.enabled === true &&
    after.status.hibernateAfterMs === 90000 &&
    after.settings.performanceMode === true &&
    after.settings.transparencyEnabled === false &&
    after.settings.backdropMaterial === 'none' &&
    after.settings.showTabPreviews === false &&
    after.transparency.effectiveOpacity === 1 &&
    after.search.enabled === true &&
    missingSwitches.length === 0 &&
    hasFeatureSwitches &&
    hasDisabledFeatures &&
    errors.length === 0;

  console.log(
    'PERF_RESULT ' +
      JSON.stringify(
        {
          ok,
          before: {
            enabled: before.status.enabled,
            performanceMode: before.settings.performanceMode,
          },
          applied: {
            ok: applied.result.ok,
            restarting: applied.result.restarting,
            enabled: applied.status.enabled,
            performanceMode: applied.settings.performanceMode,
          },
          afterRestart: {
            enabled: after.status.enabled,
            hibernateAfterMs: after.status.hibernateAfterMs,
            performanceMode: after.settings.performanceMode,
            transparencyEnabled: after.settings.transparencyEnabled,
            backdropMaterial: after.settings.backdropMaterial,
            showTabPreviews: after.settings.showTabPreviews,
            effectiveOpacity: after.transparency.effectiveOpacity,
            searchEnabled: after.search.enabled,
          },
          missingSwitches,
          hasFeatureSwitches,
          hasDisabledFeatures,
          commandLineSample: commandLine
            .filter((a) => a.startsWith('--disable') || a.includes('features='))
            .slice(0, 20),
          errors,
        },
        null,
        2
      )
  );

  killProfileProcesses();
  try {
    execSync(`taskkill /PID ${restartChild.pid} /T /F`, { stdio: 'ignore' });
  } catch {}
  process.exit(ok ? 0 : 1);
})().catch((err) => {
  console.log('PERF_RESULT ' + JSON.stringify({ ok: false, reason: String(err), log: out.join('').slice(-2000) }));
  killProfileProcesses();
  process.exit(1);
});
