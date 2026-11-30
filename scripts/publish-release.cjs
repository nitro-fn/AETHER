// Publishes the prepared AETHER installer, checksum, feed, and notes to a
// GitHub Release using GITHUB_TOKEN.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const root = path.join(__dirname, '..');
const releaseDir = path.join(root, 'release');
const feedPath = path.join(releaseDir, 'latest.json');
if (!fs.existsSync(feedPath)) throw new Error('Missing release/latest.json. Run npm run release:prepare first.');

const token = process.env.GITHUB_TOKEN;
if (!token) throw new Error('GITHUB_TOKEN is required to publish a release.');

const feed = JSON.parse(fs.readFileSync(feedPath, 'utf8'));
const repo = process.env.GITHUB_REPOSITORY || 'nitro-fn/AETHER';
const api = `https://api.github.com/repos/${repo}`;
const headers = {
  Authorization: `Bearer ${token}`,
  Accept: 'application/vnd.github+json',
  'User-Agent': 'Aether-Release/1.0',
  'X-GitHub-Api-Version': '2022-11-28',
};

async function request(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { ...headers, ...(options.headers || {}) },
  });
  const text = await response.text();
  let data = text;
  try { data = JSON.parse(text); } catch { }
  if (!response.ok) {
    const error = new Error(`HTTP ${response.status}: ${typeof data === 'string' ? data.slice(0, 400) : JSON.stringify(data).slice(0, 400)}`);
    error.status = response.status;
    error.data = data;
    throw error;
  }
  return data;
}

async function uploadAsset(releaseId, name, filePath) {
  const url = `https://uploads.github.com/repos/${repo}/releases/${releaseId}/assets?name=${encodeURIComponent(name)}`;
  const curl = process.platform === 'win32' ? 'curl.exe' : 'curl';
  const result = spawnSync(curl, [
    '--fail-with-body',
    '--silent',
    '--show-error',
    '--retry', '4',
    '--retry-all-errors',
    '--retry-delay', '3',
    '--connect-timeout', '30',
    '--max-time', '900',
    '-H', `Authorization: Bearer ${token}`,
    '-H', 'Accept: application/vnd.github+json',
    '-H', 'Content-Type: application/octet-stream',
    '--data-binary', `@${filePath}`,
    url,
  ], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });

  if (!result.error && result.status === 0) return;

  const buffer = fs.readFileSync(filePath);
  let lastError;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      await request(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream', 'Content-Length': String(buffer.length) },
        body: buffer,
      });
      return;
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, 3000 * (attempt + 1)));
    }
  }
  throw new Error(
    `Asset upload failed for ${name}: ${result.error?.message || result.stderr?.slice(0, 300) || lastError?.message || 'unknown error'}`
  );
}

(async () => {
  let release;
  try {
    release = await request(`${api}/releases/tags/${encodeURIComponent(feed.tag)}`);
    await request(`${api}/releases/${release.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ name: feed.name, body: feed.body, draft: false, prerelease: false }),
    });
  } catch (error) {
    if (error.status !== 404) throw error;
    release = await request(`${api}/releases`, {
      method: 'POST',
      body: JSON.stringify({
        tag_name: feed.tag,
        name: feed.name,
        body: feed.body,
        draft: false,
        prerelease: false,
      }),
    });
  }

  const assets = await request(`${api}/releases/${release.id}/assets?per_page=100`);
  const byName = new Map(assets.map((asset) => [asset.name, asset.id]));
  const files = [
    ...feed.assets.map((asset) => asset.name),
    'latest.json',
    'RELEASE_NOTES.md',
  ].filter((name, index, all) => all.indexOf(name) === index && fs.existsSync(path.join(releaseDir, name)));

  for (const name of files) {
    const existingId = byName.get(name);
    if (existingId) {
      await request(`${api}/releases/assets/${existingId}`, { method: 'DELETE' });
    }
    await uploadAsset(release.id, name, path.join(releaseDir, name));
    console.log('UPLOADED ' + name);
  }

  const finalAssets = await request(`${api}/releases/${release.id}/assets?per_page=100`);
  const finalNames = new Set(finalAssets.map((asset) => asset.name));
  for (const name of files) {
    if (!finalNames.has(name)) throw new Error(`Release verification failed: ${name} is not attached`);
  }
  console.log('VERIFIED_ASSETS ' + files.join(', '));
  console.log('RELEASE_URL ' + release.html_url);
  console.log('VERSION ' + feed.version);
})().catch((error) => {
  console.error('RELEASE_PUBLISH_FAILED ' + error.message);
  process.exit(1);
});
