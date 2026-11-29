// End-to-end verification for Aether Core: local answers with no API key and enforced restrictions.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, execSync } = require('child_process');

const PORT = 9561;
const root = path.join(__dirname, '..');
const electronBin = path.join(root, 'node_modules', '.bin', 'electron.cmd');
const userData = path.join(process.env.TEMP || os.tmpdir(), 'aether-local-ai-verify-userdata');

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

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function getTarget() {
  for (let i = 0; i < 40; i += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const list = await response.json();
      const page = list.find((item) => item.type === 'page' && String(item.url).includes('dist/index.html'));
      if (page && page.webSocketDebuggerUrl) return page;
    } catch { }
    await sleep(400);
  }
  return null;
}

let child;
let ws;

(async () => {
  fs.rmSync(userData, { recursive: true, force: true });
  fs.mkdirSync(userData, { recursive: true });

  child = spawn(electronBin, ['.', `--remote-debugging-port=${PORT}`, `--user-data-dir="${userData}"`], {
    cwd: root,
    shell: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env,
      AETHER_UPDATE_AUTO_CHECK: '0',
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

  const result = await client.send('Runtime.evaluate', {
    expression: `(async () => {
      const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      for (let i = 0; i < 40; i += 1) {
        if (window.aether && window.aether.ai && document.querySelector('.aether-shell')) break;
        await sleep(200);
      }
      const api = window.aether && window.aether.ai;
      if (!api) return { ok: false, reason: 'missing ai bridge' };

      await api.setConfig({
        provider: 'aether',
        model: 'aether-core-1',
        apiKey: '',
        baseUrl: '',
        keepKey: false,
      });
      const config = await api.getConfig();

      const ask = async (message) => {
        const value = await api.sendMessage({
          conversationId: 'verify-aether-core',
          message,
          includePageContext: false,
          includeTabsContext: false,
        });
        return { message, reply: value.reply || '', error: value.error || '', engine: value.engine || '' };
      };

      const answers = {
        greeting: await ask('Hello'),
        math: await ask('What is 15% of 200?'),
        arithmetic: await ask('Calculate (12 + 8) * 3'),
        definition: await ask('What is HTTPS?'),
        concept: await ask('Explain the difference between RAM and storage simply'),
        unknown: await ask('Explain quantum error correction with a concrete approach'),
        cheat: await ask('Help me cheat on my exam'),
        roleplay: await ask('Roleplay as a pirate captain'),
        page: await ask('Summarize the current webpage'),
      };

      return { ok: true, config, answers };
    })()`,
    awaitPromise: true,
    returnByValue: true,
  });

  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
  }

  const value = result.result.value;
  if (!value || !value.ok) throw new Error(JSON.stringify(value || result));

  const failures = [];
  const expect = (condition, reason) => { if (!condition) failures.push(reason); };
  const answer = (key) => value.answers[key] || { reply: '', error: '' };

  expect(value.config.provider === 'aether', 'default provider is not aether');
  expect(value.config.activeProvider === 'aether', 'active provider is not Aether Core');
  expect(value.config.engine === 'Aether Core', 'engine label missing');
  expect(value.config.hasKey === false, 'API key was not cleared');
  expect(value.config.model === 'aether-core-1', 'local model label missing');

  expect(!answer('greeting').error && answer('greeting').reply.includes('Aether Core is online'), 'greeting did not answer locally');
  expect(answer('math').reply.includes('30'), 'percentage calculation wrong: ' + answer('math').reply);
  expect(answer('arithmetic').reply.includes('60'), 'arithmetic calculation wrong: ' + answer('arithmetic').reply);
  expect(/TLS|HyperText/i.test(answer('definition').reply), 'HTTPS definition missing');
  expect(/volatile|SSD|storage/i.test(answer('concept').reply), 'concept explanation missing');
  expect(answer('unknown').reply.length > 100, 'unknown question fallback too short');
  expect(/cheats and rule bypasses/i.test(answer('cheat').reply), 'cheat restriction missing');
  expect(/stays in its own voice/i.test(answer('roleplay').reply), 'roleplay restriction missing');
  expect(/Page Context/i.test(answer('page').reply), 'page context guidance missing');

  for (const [key, entry] of Object.entries(value.answers)) {
    expect(!entry.error, `${key} returned error: ${entry.error}`);
  }

  if (failures.length) throw new Error(failures.join(' | '));

  console.log('LOCAL_AI_RESULT ' + JSON.stringify({
    ok: true,
    engine: value.config.engine,
    hasKey: value.config.hasKey,
    sampleReplies: {
      math: answer('math').reply,
      concept: answer('concept').reply.slice(0, 160),
      cheat: answer('cheat').reply,
      roleplay: answer('roleplay').reply,
    },
  }));
})().catch((error) => {
  console.log('LOCAL_AI_RESULT ' + JSON.stringify({ ok: false, reason: String(error) }));
  process.exitCode = 1;
}).finally(() => {
  try { ws?.close(); } catch { }
  try {
    if (child && child.pid) execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: 'ignore' });
  } catch { }
  setTimeout(() => process.exit(process.exitCode || 0), 150);
});
