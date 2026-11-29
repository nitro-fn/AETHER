const { spawn, execSync } = require('child_process');
const http = require('http');
const path = require('path');
const fs = require('fs');

const PORT = 9336;
const API_PORT = 9337;
const root = path.join(__dirname, '..');
const electronBin = path.join(root, 'node_modules', '.bin', 'electron.cmd');
const tmp = process.env.TEMP || process.env.TMP || root;
const profile = path.join(tmp, 'aether-search-verify-profile');

const server = http.createServer((req, res) => {
  const url = new URL(req.url || '/', 'http://127.0.0.1');
  res.setHeader('Content-Type', 'application/json');

  if (url.pathname.includes('customsearch')) {
    res.end(
      JSON.stringify({
        items: [
          {
            title: 'Example Source',
            link: 'https://example.com/aether',
            snippet: 'Aether Search is a branded web search layer with AI answers.',
            displayLink: 'example.com',
          },
          {
            title: 'Second Source',
            link: 'https://example.org/aether',
            snippet: 'Search results are synthesized by Attendent when an API key is connected.',
            displayLink: 'example.org',
          },
        ],
      })
    );
    return;
  }

  if (url.pathname.includes('chat/completions')) {
    res.end(
      JSON.stringify({
        choices: [
          {
            message: {
              role: 'assistant',
              content: 'Aether test answer [1]\nIt uses connected search results [2].',
            },
          },
        ],
      })
    );
    return;
  }

  res.statusCode = 404;
  res.end(JSON.stringify({ error: { message: 'unknown verification endpoint' } }));
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = [];

fs.rmSync(profile, { recursive: true, force: true });
fs.mkdirSync(profile, { recursive: true });

server.listen(API_PORT, '127.0.0.1');

const child = spawn(
  electronBin,
  ['.', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`],
  {
    cwd: root,
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: true,
    env: {
      ...process.env,
      AETHER_SEARCH_API_BASE: `http://127.0.0.1:${API_PORT}/customsearch/v1`,
    },
  }
);
child.stdout.on('data', (d) => out.push(String(d)));
child.stderr.on('data', (d) => out.push(String(d)));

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
      'SEARCH_RESULT ' + JSON.stringify({ ok: false, reason: 'no devtools target', log: out.join('').slice(-2000) })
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

  const configured = await evaluate(`(async () => {
    const ai = await window.aether.ai.setConfig({
      provider: 'custom',
      model: 'verify-model',
      apiKey: 'sk-verify',
      baseUrl: 'http://127.0.0.1:${API_PORT}/v1'
    });
    const search = await window.aether.search.setConfig({
      enabled: true,
      cx: 'verify-cx',
      apiKey: 'AIzaVerify'
    });
    const settings = await window.aether.browser.updateSettings({ searchEngine: 'aether' });
    return { ai, search, engine: settings.searchEngine };
  })()`);

  const tabList = await evaluate(`window.aether.tabs.list()`);
  const tab = (tabList.tabs || []).find((t) => String(t.url).startsWith('aether://newtab')) || (tabList.tabs || [])[0];
  if (!tab) throw new Error('no tab available for search verification');

  await evaluate(`window.aether.tabs.navigate(${JSON.stringify(tab.id)}, 'what is aether search')`);
  await sleep(3500);

  const state = await evaluate(`window.aether.tabs.list()`);
  const searchTab = (state.tabs || []).find((t) => t.id === tab.id);

  const ui = await evaluate(`(() => {
    const text = document.body.innerText.replace(/\\s+/g, ' ');
    return {
      pageTitle: text.includes('Aether Search'),
      answer: text.includes('Aether test answer [1]'),
      sourceTitle: text.includes('Example Source'),
      connection: text.includes('Google results connected') && text.includes('Attendent connected'),
      sourceButtons: [...document.querySelectorAll('button')].filter((b) => /^\\[\\d+\\]/.test((b.textContent || '').trim())).length,
      textSample: text.slice(0, 700)
    };
  })()`);

  const direct = await evaluate(`window.aether.search.run('direct query')`);

  const shot = await c.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(root, 'search-live.png'), Buffer.from(shot.data, 'base64'));

  const cdpErrors = c.events
    .filter((e) => e.method === 'Runtime.exceptionThrown' || (e.method === 'Log.entryAdded' && e.params.entry.level === 'error'))
    .map((e) =>
      e.method === 'Runtime.exceptionThrown'
        ? `exception: ${e.params.exceptionDetails.exception?.description || e.params.exceptionDetails.text}`
        : `log: ${e.params.entry.text}`
    )
    .slice(0, 8);

  const ok =
    configured.engine === 'aether' &&
    configured.ai.hasKey &&
    configured.search.hasKey &&
    String(searchTab?.url || '').startsWith('aether://search?q=') &&
    ui.pageTitle &&
    ui.answer &&
    ui.sourceTitle &&
    ui.connection &&
    ui.sourceButtons >= 2 &&
    direct.answer.includes('Aether test answer') &&
    direct.results.length === 2 &&
    cdpErrors.length === 0;

  console.log(
    'SEARCH_RESULT ' +
      JSON.stringify({
        ok,
        configured,
        tabUrl: searchTab?.url,
        ui,
        direct: {
          query: direct.query,
          searchConnected: direct.searchConnected,
          aiConnected: direct.aiConnected,
          resultCount: direct.results.length,
          answer: direct.answer,
        },
        cdpErrors,
      })
  );

  ws.close();
  server.close();
  try { execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: 'ignore' }); } catch {}
  process.exit(ok ? 0 : 1);
})().catch((err) => {
  console.log('SEARCH_RESULT ' + JSON.stringify({ ok: false, reason: String(err), log: out.join('').slice(-2000) }));
  server.close();
  try { execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: 'ignore' }); } catch {}
  process.exit(1);
});
