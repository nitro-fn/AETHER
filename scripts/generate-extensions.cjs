// Generates the Aether Chrome Web Store extension family and upload-ready ZIPs.
// Source of truth for every extension under extensions/ and dist-extensions/.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const root = path.join(__dirname, '..');
const extensionsRoot = path.join(root, 'extensions');
const zipRoot = path.join(root, 'dist-extensions');

const ICON_SIZES = [16, 32, 48, 128];
const icons = {
  16: 'icons/icon16.png',
  32: 'icons/icon32.png',
  48: 'icons/icon48.png',
  128: 'icons/icon128.png',
};

// ---------- binary writers ----------

let crcTable;
function crc32(buffer) {
  if (!crcTable) {
    crcTable = new Int32Array(256);
    for (let n = 0; n < 256; n += 1) {
      let c = n;
      for (let k = 0; k < 8; k += 1) {
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      }
      crcTable[n] = c;
    }
  }
  let crc = -1;
  for (const byte of buffer) {
    crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ -1) >>> 0;
}

function pngChunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([length, body, crc]);
}

function buildPng(size) {
  const stride = size * 4 + 1;
  const raw = Buffer.alloc(stride * size);

  function setPixel(x, y, color) {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const offset = y * stride + 1 + x * 4;
    raw[offset] = color[0];
    raw[offset + 1] = color[1];
    raw[offset + 2] = color[2];
    raw[offset + 3] = 255;
  }

  function line(x0, y0, x1, y1, thickness, color) {
    let x = Math.round(x0);
    let y = Math.round(y0);
    const endX = Math.round(x1);
    const endY = Math.round(y1);
    const dx = Math.abs(endX - x);
    const dy = Math.abs(endY - y);
    const sx = x < endX ? 1 : -1;
    const sy = y < endY ? 1 : -1;
    let err = dx - dy;
    const radius = Math.max(0, Math.floor(thickness / 2));

    for (;;) {
      for (let oy = -radius; oy <= radius; oy += 1) {
        for (let ox = -radius; ox <= radius; ox += 1) {
          setPixel(x + ox, y + oy, color);
        }
      }
      if (x === endX && y === endY) break;
      const e2 = 2 * err;
      if (e2 > -dy) {
        err -= dy;
        x += sx;
      }
      if (e2 < dx) {
        err += dx;
        y += sy;
      }
    }
  }

  const bg = [11, 12, 11];
  const edge = [48, 52, 48];
  const bright = [232, 231, 226];

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      setPixel(x, y, bg);
    }
  }

  const inset = Math.max(1, Math.round(size * 0.06));
  line(inset, inset, size - 1 - inset, inset, Math.max(1, Math.round(size * 0.03)), edge);
  line(size - 1 - inset, inset, size - 1 - inset, size - 1 - inset, Math.max(1, Math.round(size * 0.03)), edge);
  line(size - 1 - inset, size - 1 - inset, inset, size - 1 - inset, Math.max(1, Math.round(size * 0.03)), edge);
  line(inset, size - 1 - inset, inset, inset, Math.max(1, Math.round(size * 0.03)), edge);

  const weight = Math.max(2, Math.round(size * 0.09));
  const leftX = size * 0.24;
  const rightX = size * 0.76;
  const apexY = size * 0.2;
  const baseY = size * 0.8;
  const barY = size * 0.58;

  line(leftX, baseY, size * 0.5, apexY, weight, bright);
  line(size * 0.5, apexY, rightX, baseY, weight, bright);
  line(size * 0.35, barY, size * 0.65, barY, Math.max(2, Math.round(size * 0.07)), bright);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function dosDateTime(date) {
  const year = Math.max(1980, date.getFullYear());
  const time = (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2);
  const day = ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  return { time, day };
}

function createZip(files) {
  const chunks = [];
  const central = [];
  const { time, day } = dosDateTime(new Date());
  let offset = 0;

  for (const file of files) {
    const name = Buffer.from(file.name, 'utf8');
    const data = file.data;
    const crc = crc32(data);

    const local = Buffer.alloc(30 + name.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(0, 8);
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(day, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    name.copy(local, 30);

    const header = Buffer.alloc(46 + name.length);
    header.writeUInt32LE(0x02014b50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(20, 6);
    header.writeUInt16LE(0, 8);
    header.writeUInt16LE(0, 10);
    header.writeUInt16LE(time, 12);
    header.writeUInt16LE(day, 14);
    header.writeUInt32LE(crc, 16);
    header.writeUInt32LE(data.length, 20);
    header.writeUInt32LE(data.length, 24);
    header.writeUInt16LE(name.length, 28);
    header.writeUInt16LE(0, 30);
    header.writeUInt16LE(0, 32);
    header.writeUInt16LE(0, 34);
    header.writeUInt16LE(0, 36);
    header.writeUInt32LE(0, 38);
    header.writeUInt32LE(offset, 42);
    name.copy(header, 46);

    chunks.push(local, data);
    central.push(header);
    offset += local.length + data.length;
  }

  const centralSize = central.reduce((sum, chunk) => sum + chunk.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(central.length, 8);
  eocd.writeUInt16LE(central.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...chunks, ...central, eocd]);
}

// ---------- shared extension shell ----------

const style = `:root {
  color-scheme: dark;
  --bg: #0b0c0b;
  --surface: #151715;
  --surface2: #1c1f1c;
  --border: #303430;
  --text: #e8e7e2;
  --muted: #9a9d98;
}

* { box-sizing: border-box; }

body {
  width: 340px;
  margin: 0;
  padding: 16px;
  background: var(--bg);
  color: var(--text);
  font: 12px/1.55 system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
}

h1 {
  margin: 0 0 3px;
  font: 600 13px/1.2 ui-monospace, SFMono-Regular, Menlo, monospace;
  letter-spacing: .12em;
}

.sub { margin: 0 0 12px; color: var(--muted); }
.section { margin-top: 14px; }
.label { display: block; margin-bottom: 5px; color: var(--muted); font-size: 11px; }

input, textarea, select, pre {
  width: 100%;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface);
  color: var(--text);
  font: 12px/1.5 ui-monospace, SFMono-Regular, Menlo, monospace;
  padding: 9px 10px;
  outline: none;
}

textarea { min-height: 92px; resize: vertical; }
input:focus, textarea:focus, select:focus { border-color: #6f746f; }

button {
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface2);
  color: var(--text);
  font: 600 11px/1 ui-monospace, SFMono-Regular, Menlo, monospace;
  letter-spacing: .04em;
  padding: 9px 11px;
  cursor: pointer;
}

button:hover { background: #252925; }
button.primary { background: var(--text); color: var(--bg); border-color: var(--text); }
button.danger { color: #f0a3a3; }

.row { display: flex; gap: 8px; align-items: center; }
.row > * { flex: 1; }
.actions { display: flex; gap: 8px; margin-top: 10px; flex-wrap: wrap; }
.actions button { flex: 1; min-width: 88px; }

.list { display: flex; flex-direction: column; gap: 8px; margin-top: 10px; }
.item {
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface);
  padding: 9px;
}
.item-title { font-weight: 700; }
.item-meta { color: var(--muted); font-size: 10.5px; margin-top: 2px; }
.item pre { margin-top: 8px; max-height: 110px; overflow: auto; white-space: pre-wrap; }

.status { margin-top: 10px; color: var(--muted); min-height: 16px; font-size: 11px; }
.badge {
  display: inline-block;
  border: 1px solid var(--border);
  border-radius: 999px;
  padding: 3px 8px;
  color: var(--muted);
  font-size: 10px;
}
mark { background: #e8e7e2; color: #0b0c0b; border-radius: 2px; }
`;

function popupHtml(ext) {
  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>${ext.name}</title>
    <link rel="stylesheet" href="style.css" />
  </head>
  <body>
    <h1>${ext.name.replace('Aether ', '')}</h1>
    <p class="sub">${ext.description}</p>
    ${ext.body}
    <script src="popup.js"></script>
  </body>
</html>
`;
}

function buildManifest(ext) {
  const manifest = {
    manifest_version: 3,
    name: ext.name,
    version: '1.0.0',
    description: ext.description,
    icons,
    action: {
      default_popup: 'popup.html',
      default_icon: icons,
    },
  };

  if (ext.permissions && ext.permissions.length) manifest.permissions = ext.permissions;
  if (ext.hostPermissions && ext.hostPermissions.length) manifest.host_permissions = ext.hostPermissions;
  if (ext.background) manifest.background = { service_worker: 'background.js' };
  return manifest;
}

function storeReadme(ext) {
  return `# ${ext.name}

Category: ${ext.category}

## Store description

${ext.storeDescription}

## Features

${ext.features.map((feature) => `- ${feature}`).join('\n')}

## Privacy

${ext.privacy}

## Upload

Upload \`dist-extensions/${ext.id}.zip\` to the Chrome Web Store Developer Dashboard. The ZIP is a complete Manifest V3 extension with icons, popup, service worker, and this listing copy.
`;
}

// ---------- extension catalog ----------

const extensions = [
  {
    id: 'aether-launcher',
    name: 'Aether Launcher',
    category: 'Work / Productivity',
    description: 'Fast keyboard-friendly launch pad for daily work, coding, and gaming tabs.',
    permissions: ['tabs', 'storage'],
    storeDescription: 'A minimal launch pad for the tabs you open every day. Save a custom home URL, jump to GitHub or YouTube, and open a pasted link in one click.',
    features: ['Custom home URL', 'Quick launch buttons for GitHub, Stack Overflow, YouTube, and Discord', 'Pasted URL opening'],
    privacy: 'Stores only the custom home URL in chrome.storage.local. No network calls and no analytics.',
    body: `
      <label class="label" for="home">Custom home URL</label>
      <input id="home" placeholder="https://your-dashboard.local" />
      <div class="actions">
        <button id="openHome" class="primary">Open Home</button>
        <button id="openPasted">Open Pasted URL</button>
      </div>
      <div class="section">
        <span class="label">Quick launch</span>
        <div class="actions">
          <button data-url="https://github.com">GitHub</button>
          <button data-url="https://stackoverflow.com">Stack Overflow</button>
          <button data-url="https://youtube.com">YouTube</button>
          <button data-url="https://discord.com">Discord</button>
        </div>
      </div>
      <div id="status" class="status"></div>
    `,
    script: `
      const home = document.getElementById('home');
      const status = document.getElementById('status');

      function normalize(value) {
        const v = String(value || '').trim();
        if (!v) return '';
        return /^https?:\\/\\//i.test(v) ? v : 'https://' + v;
      }

      function open(value) {
        const url = normalize(value);
        if (!url) return;
        chrome.tabs.create({ url });
        status.textContent = 'Opened ' + url;
      }

      chrome.storage.local.get(['aetherHome'], (data) => {
        home.value = data.aetherHome || 'https://github.com';
      });

      home.addEventListener('change', () => {
        chrome.storage.local.set({ aetherHome: normalize(home.value) });
      });

      document.getElementById('openHome').addEventListener('click', () => open(home.value));
      document.getElementById('openPasted').addEventListener('click', async () => {
        try {
          const text = await navigator.clipboard.readText();
          open(text);
        } catch (error) {
          status.textContent = 'Clipboard read blocked. Paste the URL into the field above.';
        }
      });

      document.querySelectorAll('[data-url]').forEach((button) => {
        button.addEventListener('click', () => open(button.dataset.url));
      });
    `,
  },
  {
    id: 'aether-focus-guard',
    name: 'Aether Focus Guard',
    category: 'Work / Gaming',
    description: 'Block distracting domains during work sprints or gaming sessions.',
    permissions: ['storage', 'declarativeNetRequest'],
    storeDescription: 'A local distraction blocker. Enter the domains that break focus and Aether blocks them at the browser network layer until the guard is turned off.',
    features: ['One-click guard toggle', 'Editable domain list', 'No account, no sync, no telemetry'],
    privacy: 'Domain list and guard state stay in chrome.storage.local. Blocking uses declarativeNetRequest with no external service.',
    body: `
      <div class="row">
        <span class="badge" id="state">OFF</span>
        <button id="toggle" class="primary">Enable Guard</button>
      </div>
      <div class="section">
        <label class="label" for="domains">Blocked domains, one per line</label>
        <textarea id="domains" spellcheck="false"></textarea>
      </div>
      <div class="actions"><button id="save">Save List</button></div>
      <div id="status" class="status"></div>
    `,
    script: `
      const domains = document.getElementById('domains');
      const state = document.getElementById('state');
      const toggle = document.getElementById('toggle');
      const status = document.getElementById('status');

      const defaults = [
        'youtube.com', 'reddit.com', 'tiktok.com', 'twitter.com',
        'x.com', 'facebook.com', 'instagram.com'
      ];

      function paint(enabled) {
        state.textContent = enabled ? 'ON' : 'OFF';
        toggle.textContent = enabled ? 'Disable Guard' : 'Enable Guard';
      }

      chrome.storage.local.get(['focusEnabled', 'focusDomains'], (data) => {
        domains.value = (data.focusDomains || defaults).join('\\n');
        paint(Boolean(data.focusEnabled));
      });

      document.getElementById('save').addEventListener('click', () => {
        const list = domains.value.split('\\n').map((item) => item.trim()).filter(Boolean);
        chrome.storage.local.set({ focusDomains: list }, () => {
          chrome.runtime.sendMessage({ type: 'focus:update' });
          status.textContent = 'Saved ' + list.length + ' domains.';
        });
      });

      toggle.addEventListener('click', () => {
        const next = state.textContent !== 'ON';
        chrome.storage.local.set({ focusEnabled: next }, () => {
          chrome.runtime.sendMessage({ type: 'focus:update' });
          paint(next);
        });
      });
    `,
    background: `
      const MAX_RULES = 1000;
      const RESOURCE_TYPES = [
        'main_frame', 'sub_frame', 'stylesheet', 'script', 'image',
        'font', 'object', 'xmlhttprequest', 'ping', 'media', 'websocket'
      ];

      function clean(domain) {
        return String(domain || '')
          .trim()
          .replace(/^https?:\\/\\//i, '')
          .replace(/^www\\./i, '')
          .split('/')[0];
      }

      function buildRules(list) {
        return list.slice(0, MAX_RULES).map((raw, index) => ({
          id: index + 1,
          priority: 1,
          action: { type: 'block' },
          condition: {
            urlFilter: '||' + clean(raw) + '^',
            resourceTypes: RESOURCE_TYPES
          }
        })).filter((rule) => rule.condition.urlFilter.length > 3);
      }

      async function refresh() {
        const data = await chrome.storage.local.get(['focusEnabled', 'focusDomains']);
        const rules = data.focusEnabled ? buildRules(data.focusDomains || []) : [];
        const removeRuleIds = Array.from({ length: MAX_RULES }, (_, index) => index + 1);
        await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds, addRules: rules });
      }

      chrome.runtime.onInstalled.addListener(refresh);
      chrome.runtime.onStartup.addListener(refresh);
      chrome.runtime.onMessage.addListener((message) => {
        if (message && message.type === 'focus:update') refresh();
      });
    `,
  },
  {
    id: 'aether-tab-sessions',
    name: 'Aether Tab Session Manager',
    category: 'Work',
    description: 'Save and restore complete tab sessions from the extension popup.',
    permissions: ['tabs', 'storage'],
    storeDescription: 'Snapshot current tabs before shutting down, then restore the entire working set with one click. Built for researchers, engineers, and anyone who keeps too many tabs open.',
    features: ['Save current tabs', 'Restore a saved session', 'Delete stale sessions'],
    privacy: 'Tab titles and URLs are stored locally in chrome.storage.local only.',
    body: `
      <div class="actions"><button id="save" class="primary">Save Current Session</button></div>
      <div id="list" class="list"></div>
      <div id="status" class="status"></div>
    `,
    script: `
      const list = document.getElementById('list');
      const status = document.getElementById('status');

      function render(sessions) {
        list.innerHTML = '';
        if (!sessions.length) {
          list.innerHTML = '<div class="item"><div class="item-title">No sessions yet</div><div class="item-meta">Save your current tabs to start.</div></div>';
          return;
        }

        sessions.slice().reverse().forEach((session) => {
          const item = document.createElement('div');
          item.className = 'item';

          const title = document.createElement('div');
          title.className = 'item-title';
          title.textContent = new Date(session.createdAt).toLocaleString();

          const meta = document.createElement('div');
          meta.className = 'item-meta';
          meta.textContent = session.tabs.length + ' tabs';

          const actions = document.createElement('div');
          actions.className = 'actions';

          const restore = document.createElement('button');
          restore.textContent = 'Restore';
          restore.addEventListener('click', () => {
            session.tabs.forEach((tab) => chrome.tabs.create({ url: tab.url }));
            status.textContent = 'Restored ' + session.tabs.length + ' tabs.';
          });

          const remove = document.createElement('button');
          remove.className = 'danger';
          remove.textContent = 'Delete';
          remove.addEventListener('click', () => {
            const next = sessions.filter((entry) => entry.id !== session.id);
            chrome.storage.local.set({ aetherSessions: next }, () => render(next));
          });

          actions.appendChild(restore);
          actions.appendChild(remove);
          item.appendChild(title);
          item.appendChild(meta);
          item.appendChild(actions);
          list.appendChild(item);
        });
      }

      chrome.storage.local.get(['aetherSessions'], (data) => render(data.aetherSessions || []));

      document.getElementById('save').addEventListener('click', () => {
        chrome.tabs.query({}, (tabs) => {
          const clean = tabs
            .filter((tab) => tab.url && !tab.url.startsWith('chrome://'))
            .map((tab) => ({ title: tab.title, url: tab.url }));

          const session = { id: String(Date.now()), createdAt: Date.now(), tabs: clean };
          chrome.storage.local.get(['aetherSessions'], (data) => {
            const sessions = data.aetherSessions || [];
            sessions.push(session);
            chrome.storage.local.set({ aetherSessions: sessions }, () => {
              render(sessions);
              status.textContent = 'Saved ' + clean.length + ' tabs.';
            });
          });
        });
      });
    `,
  },
  {
    id: 'aether-meeting-notes',
    name: 'Aether Meeting Notes',
    category: 'Work',
    description: 'Fast local meeting notes with Markdown export.',
    permissions: ['storage', 'downloads'],
    storeDescription: 'A no-friction notepad for calls, standups, and interviews. Notes autosave locally and export as a Markdown file when the meeting ends.',
    features: ['Autosave while typing', 'Markdown-friendly text area', 'One-click .md export'],
    privacy: 'Notes stay in chrome.storage.local until export. No cloud storage.',
    body: `
      <label class="label" for="note">Meeting note</label>
      <textarea id="note" style="min-height:180px" placeholder="# Standup\\n- Done\\n- Blocked"></textarea>
      <div class="actions">
        <button id="export" class="primary">Export .md</button>
        <button id="clear" class="danger">Clear</button>
      </div>
      <div id="status" class="status"></div>
    `,
    script: `
      const note = document.getElementById('note');
      const status = document.getElementById('status');
      let timer = null;

      chrome.storage.local.get(['aetherMeetingNote'], (data) => {
        note.value = data.aetherMeetingNote || '';
      });

      note.addEventListener('input', () => {
        window.clearTimeout(timer);
        timer = window.setTimeout(() => {
          chrome.storage.local.set({ aetherMeetingNote: note.value });
          status.textContent = 'Saved locally.';
        }, 250);
      });

      document.getElementById('clear').addEventListener('click', () => {
        note.value = '';
        chrome.storage.local.set({ aetherMeetingNote: '' });
        status.textContent = 'Cleared.';
      });

      document.getElementById('export').addEventListener('click', () => {
        const blob = new Blob([note.value], { type: 'text/markdown' });
        const url = URL.createObjectURL(blob);
        const stamp = new Date().toISOString().slice(0, 10);
        chrome.downloads.download({ url, filename: 'aether-notes-' + stamp + '.md', saveAs: true }, () => {
          URL.revokeObjectURL(url);
          status.textContent = 'Markdown export started.';
        });
      });
    `,
  },
  {
    id: 'aether-clipboard-vault',
    name: 'Aether Clipboard Vault',
    category: 'Work / Coding',
    description: 'Save text snippets locally and copy them back instantly.',
    permissions: ['storage', 'clipboardWrite'],
    storeDescription: 'A local vault for addresses, responses, commands, and repeated text. Save an item once, copy it back in two clicks.',
    features: ['Labeled clipboard entries', 'Instant copy', 'Local-only storage'],
    privacy: 'All vault entries are stored in chrome.storage.local. The extension makes no network requests.',
    body: `
      <input id="label" placeholder="Label" />
      <div class="section"><textarea id="value" placeholder="Text to save"></textarea></div>
      <div class="actions"><button id="save" class="primary">Save Entry</button></div>
      <div id="list" class="list"></div>
      <div id="status" class="status"></div>
    `,
    script: `
      const label = document.getElementById('label');
      const value = document.getElementById('value');
      const list = document.getElementById('list');
      const status = document.getElementById('status');

      async function copyText(text) {
        try {
          await navigator.clipboard.writeText(text);
        } catch (error) {
          const temp = document.createElement('textarea');
          temp.value = text;
          document.body.appendChild(temp);
          temp.select();
          document.execCommand('copy');
          temp.remove();
        }
      }

      function render(items) {
        list.innerHTML = '';
        items.forEach((item) => {
          const row = document.createElement('div');
          row.className = 'item';

          const title = document.createElement('div');
          title.className = 'item-title';
          title.textContent = item.label || 'Untitled';

          const preview = document.createElement('pre');
          preview.textContent = item.value.length > 180 ? item.value.slice(0, 180) + '...' : item.value;

          const actions = document.createElement('div');
          actions.className = 'actions';

          const copy = document.createElement('button');
          copy.textContent = 'Copy';
          copy.addEventListener('click', () => copyText(item.value));

          const remove = document.createElement('button');
          remove.className = 'danger';
          remove.textContent = 'Delete';
          remove.addEventListener('click', () => {
            const next = items.filter((entry) => entry.id !== item.id);
            chrome.storage.local.set({ aetherClipboard: next }, () => render(next));
          });

          actions.appendChild(copy);
          actions.appendChild(remove);
          row.appendChild(title);
          row.appendChild(preview);
          row.appendChild(actions);
          list.appendChild(row);
        });
      }

      chrome.storage.local.get(['aetherClipboard'], (data) => render(data.aetherClipboard || []));

      document.getElementById('save').addEventListener('click', () => {
        if (!value.value) return;
        chrome.storage.local.get(['aetherClipboard'], (data) => {
          const items = data.aetherClipboard || [];
          items.push({ id: String(Date.now()), label: label.value.trim(), value: value.value });
          chrome.storage.local.set({ aetherClipboard: items }, () => {
            label.value = '';
            value.value = '';
            render(items);
            status.textContent = 'Saved.';
          });
        });
      });
    `,
  },
  {
    id: 'aether-code-snippets',
    name: 'Aether Code Snippet Vault',
    category: 'Coding',
    description: 'Store reusable code snippets by language and copy them instantly.',
    permissions: ['storage', 'clipboardWrite'],
    storeDescription: 'A local snippet manager for boilerplate, shell commands, SQL queries, and framework patterns. Tag each snippet by language and filter the list as you type.',
    features: ['Language-tagged snippets', 'Live filter', 'One-click copy'],
    privacy: 'Snippets stay in chrome.storage.local. No remote storage or telemetry.',
    body: `
      <div class="row">
        <input id="language" placeholder="language" />
        <input id="title" placeholder="snippet title" />
      </div>
      <div class="section"><textarea id="code" spellcheck="false" placeholder="Code..."></textarea></div>
      <div class="actions"><button id="save" class="primary">Save Snippet</button></div>
      <div class="section"><input id="filter" placeholder="Filter snippets" /></div>
      <div id="list" class="list"></div>
      <div id="status" class="status"></div>
    `,
    script: `
      const language = document.getElementById('language');
      const title = document.getElementById('title');
      const code = document.getElementById('code');
      const filter = document.getElementById('filter');
      const list = document.getElementById('list');
      const status = document.getElementById('status');
      let all = [];

      async function copyText(text) {
        try {
          await navigator.clipboard.writeText(text);
        } catch (error) {
          const temp = document.createElement('textarea');
          temp.value = text;
          document.body.appendChild(temp);
          temp.select();
          document.execCommand('copy');
          temp.remove();
        }
      }

      function render() {
        const term = filter.value.toLowerCase();
        const shown = all.filter((snippet) => {
          return (snippet.language + ' ' + snippet.title + ' ' + snippet.code).toLowerCase().includes(term);
        });

        list.innerHTML = '';
        shown.forEach((snippet) => {
          const row = document.createElement('div');
          row.className = 'item';

          const heading = document.createElement('div');
          heading.className = 'item-title';
          heading.textContent = snippet.language + ' · ' + snippet.title;

          const pre = document.createElement('pre');
          pre.textContent = snippet.code;

          const actions = document.createElement('div');
          actions.className = 'actions';

          const copy = document.createElement('button');
          copy.textContent = 'Copy';
          copy.addEventListener('click', () => copyText(snippet.code));

          const remove = document.createElement('button');
          remove.className = 'danger';
          remove.textContent = 'Delete';
          remove.addEventListener('click', () => {
            all = all.filter((entry) => entry.id !== snippet.id);
            chrome.storage.local.set({ aetherSnippets: all }, render);
          });

          actions.appendChild(copy);
          actions.appendChild(remove);
          row.appendChild(heading);
          row.appendChild(pre);
          row.appendChild(actions);
          list.appendChild(row);
        });
      }

      chrome.storage.local.get(['aetherSnippets'], (data) => {
        all = data.aetherSnippets || [];
        render();
      });

      filter.addEventListener('input', render);

      document.getElementById('save').addEventListener('click', () => {
        if (!code.value) return;
        all.push({
          id: String(Date.now()),
          language: language.value.trim() || 'text',
          title: title.value.trim() || 'Untitled',
          code: code.value
        });
        chrome.storage.local.set({ aetherSnippets: all }, () => {
          language.value = '';
          title.value = '';
          code.value = '';
          render();
          status.textContent = 'Snippet saved.';
        });
      });
    `,
  },
  {
    id: 'aether-regex-lab',
    name: 'Aether Regex Lab',
    category: 'Coding',
    description: 'Test regular expressions against sample text without leaving the browser.',
    storeDescription: 'A compact regex workbench for engineers. Enter a pattern, set flags, and see every match highlighted immediately.',
    features: ['Flag support', 'Live match counter', 'HTML-safe highlighting'],
    privacy: 'Everything runs locally in the popup. No data leaves the browser.',
    body: `
      <div class="row">
        <input id="pattern" placeholder="pattern" />
        <input id="flags" placeholder="gim" style="max-width:72px" />
      </div>
      <div class="section"><textarea id="text" placeholder="Test string"></textarea></div>
      <div class="actions"><button id="run" class="primary">Run Regex</button></div>
      <div class="section"><pre id="output"></pre></div>
      <div id="status" class="status"></div>
    `,
    script: `
      const pattern = document.getElementById('pattern');
      const flags = document.getElementById('flags');
      const text = document.getElementById('text');
      const output = document.getElementById('output');
      const status = document.getElementById('status');

      function escapeHtml(value) {
        return value.replace(/[&<>]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[char]);
      }

      function run() {
        if (!pattern.value) {
          output.textContent = '';
          status.textContent = 'Enter a pattern.';
          return;
        }

        try {
          const expression = new RegExp(pattern.value, flags.value);
          const source = text.value;
          const matches = source.match(expression) || [];
          const highlightFlags = expression.flags.includes('g') ? expression.flags : expression.flags + 'g';
          const highlighter = new RegExp(expression.source, highlightFlags);
          const highlighted = escapeHtml(source).replace(highlighter, (match) => {
            return '<mark>' + escapeHtml(match) + '</mark>';
          });
          output.innerHTML = highlighted || '&nbsp;';
          status.textContent = matches.length + ' match(es)';
        } catch (error) {
          output.textContent = '';
          status.textContent = 'Invalid pattern: ' + error.message;
        }
      }

      document.getElementById('run').addEventListener('click', run);
      document.addEventListener('keydown', (event) => {
        if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') run();
      });
    `,
  },
  {
    id: 'aether-json-formatter',
    name: 'Aether JSON Formatter',
    category: 'Coding',
    description: 'Format, minify, and copy JSON payloads instantly.',
    permissions: ['clipboardWrite'],
    storeDescription: 'Paste raw JSON and turn it into readable output. Useful for API debugging, config editing, and log inspection.',
    features: ['Pretty print', 'Minify', 'Copy formatted output'],
    privacy: 'JSON is processed entirely inside the popup and is never uploaded.',
    body: `
      <textarea id="input" spellcheck="false" placeholder="{ &quot;key&quot;: &quot;value&quot; }"></textarea>
      <div class="actions">
        <button id="format" class="primary">Format</button>
        <button id="minify">Minify</button>
        <button id="copy">Copy Output</button>
      </div>
      <div class="section"><pre id="output">Output appears here.</pre></div>
      <div id="status" class="status"></div>
    `,
    script: `
      const input = document.getElementById('input');
      const output = document.getElementById('output');
      const status = document.getElementById('status');

      function parse() {
        try {
          return JSON.parse(input.value);
        } catch (error) {
          status.textContent = 'Invalid JSON: ' + error.message;
          return null;
        }
      }

      document.getElementById('format').addEventListener('click', () => {
        const value = parse();
        if (value === null) return;
        output.textContent = JSON.stringify(value, null, 2);
        status.textContent = 'Formatted.';
      });

      document.getElementById('minify').addEventListener('click', () => {
        const value = parse();
        if (value === null) return;
        output.textContent = JSON.stringify(value);
        status.textContent = 'Minified.';
      });

      document.getElementById('copy').addEventListener('click', async () => {
        if (!output.textContent) return;
        try {
          await navigator.clipboard.writeText(output.textContent);
          status.textContent = 'Copied.';
        } catch (error) {
          status.textContent = 'Copy blocked by browser.';
        }
      });
    `,
  },
  {
    id: 'aether-git-sheet',
    name: 'Aether Git Command Sheet',
    category: 'Coding',
    description: 'Searchable Git command reference with one-click copy.',
    permissions: ['clipboardWrite'],
    storeDescription: 'A fast local cheat sheet for the Git commands used every day: branches, rebase, stash, reset, remotes, and recovery.',
    features: ['Filter by keyword', 'Copy command to clipboard', 'Works offline'],
    privacy: 'No permissions beyond clipboard write. All command data is bundled in the extension.',
    body: `
      <input id="filter" placeholder="Search git commands" />
      <div id="list" class="list"></div>
      <div id="status" class="status"></div>
    `,
    script: `
      const commands = [
        ['Status', 'git status --short'],
        ['Switch branch', 'git switch -c feature/name'],
        ['List branches', 'git branch -a'],
        ['Stage all', 'git add -A'],
        ['Commit', 'git commit -m "message"'],
        ['Pull rebase', 'git pull --rebase'],
        ['Push', 'git push -u origin HEAD'],
        ['Stash', 'git stash push -m "wip"'],
        ['Stash pop', 'git stash pop'],
        ['Undo last commit', 'git reset --soft HEAD~1'],
        ['Discard file', 'git restore --source=HEAD -- path/to/file'],
        ['Amend commit', 'git commit --amend --no-edit'],
        ['Interactive rebase', 'git rebase -i HEAD~5'],
        ['Show log', 'git log --oneline --graph --decorate -20'],
        ['Prune remotes', 'git fetch --prune'],
        ['Find commit', 'git log -S"text" --oneline'],
        ['Clean untracked', 'git clean -fd'],
        ['Clone shallow', 'git clone --depth=1 URL']
      ];

      const filter = document.getElementById('filter');
      const list = document.getElementById('list');
      const status = document.getElementById('status');

      function render() {
        const term = filter.value.toLowerCase();
        list.innerHTML = '';
        commands.filter((entry) => (entry[0] + ' ' + entry[1]).toLowerCase().includes(term)).forEach((entry) => {
          const name = entry[0];
          const command = entry[1];

          const row = document.createElement('div');
          row.className = 'item';

          const title = document.createElement('div');
          title.className = 'item-title';
          title.textContent = name;

          const pre = document.createElement('pre');
          pre.textContent = command;

          const copy = document.createElement('button');
          copy.textContent = 'Copy';
          copy.addEventListener('click', async () => {
            try {
              await navigator.clipboard.writeText(command);
              status.textContent = 'Copied ' + name;
            } catch (error) {
              status.textContent = 'Copy blocked by browser.';
            }
          });

          row.appendChild(title);
          row.appendChild(pre);
          row.appendChild(copy);
          list.appendChild(row);
        });
      }

      filter.addEventListener('input', render);
      render();
    `,
  },
  {
    id: 'aether-game-wiki',
    name: 'Aether Game Wiki Lookup',
    category: 'Gaming',
    description: 'Right-click any game term to search wiki results instantly.',
    permissions: ['contextMenus', 'tabs'],
    storeDescription: 'Select a boss, item, quest, or build term and open wiki search results from the context menu. Built for guides, wikis, and live co-op research.',
    features: ['Selection context menu', 'General wiki search', 'Fandom-focused search'],
    privacy: 'Searches open in a normal browser tab. The extension stores no data.',
    body: `
      <span class="label">Quick open</span>
      <div class="actions">
        <button data-url="https://www.ign.com/wikis">IGN Wikis</button>
        <button data-url="https://www.fandom.com">Fandom</button>
        <button data-url="https://wiki.gg">Wiki.gg</button>
      </div>
      <div class="section"><p class="sub">Select text on a page, right-click it, then choose a wiki search.</p></div>
    `,
    script: `
      document.querySelectorAll('[data-url]').forEach((button) => {
        button.addEventListener('click', () => chrome.tabs.create({ url: button.dataset.url }));
      });
    `,
    background: `
      const GENERAL = 'aetherWikiGeneral';
      const FANDOM = 'aetherWikiFandom';

      function installMenus() {
        chrome.contextMenus.removeAll(() => {
          chrome.contextMenus.create({
            id: GENERAL,
            title: "Search wiki for '%s'",
            contexts: ['selection']
          });
          chrome.contextMenus.create({
            id: FANDOM,
            title: "Search Fandom for '%s'",
            contexts: ['selection']
          });
        });
      }

      chrome.runtime.onInstalled.addListener(installMenus);
      chrome.runtime.onStartup.addListener(installMenus);

      chrome.contextMenus.onClicked.addListener((info) => {
        const query = String(info.selectionText || '').trim();
        if (!query) return;

        const target = info.menuItemId === FANDOM
          ? 'https://www.google.com/search?q=' + encodeURIComponent(query + ' site:fandom.com')
          : 'https://www.google.com/search?q=' + encodeURIComponent(query + ' wiki');

        chrome.tabs.create({ url: target });
      });
    `,
  },
  {
    id: 'aether-game-timer',
    name: 'Aether Game Session Timer',
    category: 'Gaming',
    description: 'Track gaming sessions with a persistent local timer.',
    permissions: ['storage'],
    storeDescription: 'A simple session clock for gaming nights. Start, pause, and reset a timer that survives popup closes and browser restarts.',
    features: ['Persistent elapsed time', 'Pause and resume', 'Optional session goal'],
    privacy: 'Timer state lives in chrome.storage.local only.',
    body: `
      <div class="row">
        <span class="badge" id="state">STOPPED</span>
        <input id="goal" placeholder="goal minutes" style="max-width:120px" />
      </div>
      <div class="section"><pre id="clock" style="font-size:24px;text-align:center;padding:18px">00:00:00</pre></div>
      <div class="actions">
        <button id="start" class="primary">Start</button>
        <button id="pause">Pause</button>
        <button id="reset" class="danger">Reset</button>
      </div>
      <div id="status" class="status"></div>
    `,
    script: `
      const clock = document.getElementById('clock');
      const state = document.getElementById('state');
      const status = document.getElementById('status');
      const goal = document.getElementById('goal');
      let data = { running: false, startedAt: 0, accumulated: 0, goalMinutes: 0 };

      function elapsedMs() {
        return data.accumulated + (data.running ? Date.now() - data.startedAt : 0);
      }

      function format(ms) {
        const total = Math.floor(ms / 1000);
        const hours = String(Math.floor(total / 3600)).padStart(2, '0');
        const minutes = String(Math.floor((total % 3600) / 60)).padStart(2, '0');
        const seconds = String(total % 60).padStart(2, '0');
        return hours + ':' + minutes + ':' + seconds;
      }

      function paint() {
        clock.textContent = format(elapsedMs());
        state.textContent = data.running ? 'RUNNING' : (data.accumulated ? 'PAUSED' : 'STOPPED');
        if (data.goalMinutes && elapsedMs() >= data.goalMinutes * 60000) {
          status.textContent = 'Goal reached.';
        }
      }

      function persist() {
        chrome.storage.local.set({ aetherGameTimer: data });
      }

      chrome.storage.local.get(['aetherGameTimer'], (result) => {
        data = Object.assign(data, result.aetherGameTimer || {});
        goal.value = data.goalMinutes ? String(data.goalMinutes) : '';
        paint();
      });

      window.setInterval(paint, 1000);

      goal.addEventListener('change', () => {
        data.goalMinutes = Number(goal.value) || 0;
        persist();
        status.textContent = 'Goal saved.';
      });

      document.getElementById('start').addEventListener('click', () => {
        if (!data.running) {
          data.running = true;
          data.startedAt = Date.now();
          status.textContent = '';
          persist();
        }
      });

      document.getElementById('pause').addEventListener('click', () => {
        if (data.running) {
          data.accumulated += Date.now() - data.startedAt;
          data.running = false;
          data.startedAt = 0;
          persist();
        }
      });

      document.getElementById('reset').addEventListener('click', () => {
        data = { running: false, startedAt: 0, accumulated: 0, goalMinutes: data.goalMinutes || 0 };
        persist();
        status.textContent = 'Timer reset.';
        paint();
      });
    `,
  },
  {
    id: 'aether-break-reminder',
    name: 'Aether Break Reminder',
    category: 'Work / Gaming',
    description: 'Local break notifications for long work or gaming sessions.',
    permissions: ['storage', 'alarms', 'notifications'],
    storeDescription: 'Set a break interval and get a local notification when it is time to step away. The alarm survives popup closes and browser restarts.',
    features: ['Configurable interval', 'Persistent alarms', 'Local notifications only'],
    privacy: 'Interval and enabled state stay in chrome.storage.local. No network access.',
    body: `
      <div class="row">
        <span class="badge" id="state">OFF</span>
        <input id="minutes" placeholder="minutes" style="max-width:120px" />
      </div>
      <div class="actions">
        <button id="toggle" class="primary">Enable Reminder</button>
      </div>
      <div id="status" class="status"></div>
    `,
    script: `
      const state = document.getElementById('state');
      const minutes = document.getElementById('minutes');
      const toggle = document.getElementById('toggle');
      const status = document.getElementById('status');

      function paint(enabled) {
        state.textContent = enabled ? 'ON' : 'OFF';
        toggle.textContent = enabled ? 'Disable Reminder' : 'Enable Reminder';
      }

      chrome.storage.local.get(['breakEnabled', 'breakMinutes'], (data) => {
        minutes.value = String(data.breakMinutes || 45);
        paint(Boolean(data.breakEnabled));
      });

      minutes.addEventListener('change', () => {
        const value = Math.max(1, Number(minutes.value) || 45);
        minutes.value = String(value);
        chrome.storage.local.get(['breakEnabled'], (data) => {
          chrome.storage.local.set({ breakMinutes: value, breakEnabled: Boolean(data.breakEnabled) }, () => {
            chrome.runtime.sendMessage({ type: 'break:update' });
            status.textContent = 'Interval saved.';
          });
        });
      });

      toggle.addEventListener('click', () => {
        const next = state.textContent !== 'ON';
        const value = Math.max(1, Number(minutes.value) || 45);
        chrome.storage.local.set({ breakEnabled: next, breakMinutes: value }, () => {
          chrome.runtime.sendMessage({ type: 'break:update' });
          paint(next);
        });
      });
    `,
    background: `
      const ALARM = 'aether-break-alarm';

      async function refresh() {
        const data = await chrome.storage.local.get(['breakEnabled', 'breakMinutes']);
        await chrome.alarms.clear(ALARM);
        if (!data.breakEnabled) return;
        const period = Math.max(1, Number(data.breakMinutes) || 45);
        chrome.alarms.create(ALARM, { periodInMinutes: period });
      }

      chrome.runtime.onInstalled.addListener(refresh);
      chrome.runtime.onStartup.addListener(refresh);
      chrome.runtime.onMessage.addListener((message) => {
        if (message && message.type === 'break:update') refresh();
      });

      chrome.alarms.onAlarm.addListener((alarm) => {
        if (alarm.name !== ALARM) return;
        chrome.notifications.create({
          type: 'basic',
          iconUrl: chrome.runtime.getURL('icons/icon48.png'),
          title: 'AETHER // Break',
          message: 'Step away from the screen for a minute.'
        });
      });
    `,
  },
];

// ---------- emit ----------

function writeFile(relative, content) {
  const target = path.join(extensionsRoot, relative);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content);
}

fs.mkdirSync(extensionsRoot, { recursive: true });
fs.mkdirSync(zipRoot, { recursive: true });

const allZipFiles = [];

for (const ext of extensions) {
  const base = ext.id;
  const manifest = buildManifest(ext);

  writeFile(path.join(base, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  writeFile(path.join(base, 'popup.html'), popupHtml(ext));
  writeFile(path.join(base, 'popup.js'), ext.script.trim() + '\n');
  writeFile(path.join(base, 'style.css'), style);
  writeFile(path.join(base, 'README.md'), storeReadme(ext));

  if (ext.background) {
    writeFile(path.join(base, 'background.js'), ext.background.trim() + '\n');
  }

  for (const size of ICON_SIZES) {
    writeFile(path.join(base, 'icons', 'icon' + size + '.png'), buildPng(size));
  }

  const extensionDir = path.join(extensionsRoot, base);
  const zipFiles = [];
  const addFiles = (dir, prefix) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const absolute = path.join(dir, entry.name);
      const name = prefix ? prefix + '/' + entry.name : entry.name;
      if (entry.isDirectory()) {
        addFiles(absolute, name);
      } else {
        zipFiles.push({ name, data: fs.readFileSync(absolute) });
      }
    }
  };
  addFiles(extensionDir, '');

  const zipPath = path.join(zipRoot, base + '.zip');
  fs.writeFileSync(zipPath, createZip(zipFiles));
  allZipFiles.push({ name: base + '.zip', data: fs.readFileSync(zipPath) });
  console.log('Built ' + base + ' -> dist-extensions/' + base + '.zip');
}

const catalog = `# Aether Extension Store Family

${extensions.length} complete Manifest V3 extensions, generated from \`scripts/generate-extensions.cjs\`.

| Extension | Category | Purpose | Upload ZIP |
| --- | --- | --- | --- |
${extensions.map((ext) => `| ${ext.name} | ${ext.category} | ${ext.description} | \`dist-extensions/${ext.id}.zip\` |`).join('\n')}

## Build

\`\`\`bash
npm run build:extensions
npm run verify:extensions
\`\`\`

Each folder under \`extensions/\` contains a full extension: manifest, popup HTML/CSS/JS, optional service worker, README listing copy, and 16/32/48/128 PNG icons. \`extensions/catalog.json\` is the machine-readable catalog consumed by AETHER's built-in Extension Store (\`aether://store\`).

## Publish

Upload each ZIP from \`dist-extensions/\` to the Chrome Web Store Developer Dashboard once to create the item and listing. Use the \`README.md\` inside each extension folder for the store description, feature bullets, and privacy text. After the item exists, enter its Chrome Web Store item ID in AETHER's Extension Store connector to upload and publish later versions through the Chrome Web Store API v2.

The publisher account, store listing fields, screenshots, and privacy-policy URL are configured in the dashboard; the code packages are complete before that step.
`;
fs.writeFileSync(path.join(extensionsRoot, 'README.md'), catalog);

const storeCatalog = {
  version: 1,
  source: 'scripts/generate-extensions.cjs',
  items: extensions.map((ext) => ({
    id: ext.id,
    name: ext.name,
    category: ext.category,
    description: ext.description,
    storeDescription: ext.storeDescription,
    features: ext.features,
    privacy: ext.privacy,
    permissions: ext.permissions || [],
    sourcePath: `extensions/${ext.id}`,
    zipPath: `dist-extensions/${ext.id}.zip`,
    chromeStoreId: '',
  })),
};
fs.writeFileSync(path.join(extensionsRoot, 'catalog.json'), JSON.stringify(storeCatalog, null, 2) + '\n');

const packPath = path.join(zipRoot, 'aether-extension-store-pack.zip');
fs.writeFileSync(packPath, createZip([
  ...allZipFiles,
  { name: 'CATALOG.md', data: Buffer.from(catalog, 'utf8') },
]));

console.log('Generated ' + extensions.length + ' extensions and store pack: dist-extensions/aether-extension-store-pack.zip');
