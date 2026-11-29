// Builds the exact assets expected by Aether's GitHub Releases updater.
// Run after `npm run build:installer`.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const root = path.join(__dirname, '..');
const downloads = path.join(process.env.USERPROFILE || path.join(root, '..'), 'Downloads');
const version = require(path.join(root, 'package.json')).version;
const installerName = `Aether-Setup-${version}.exe`;
const installerSource = path.join(downloads, installerName);
const releaseDir = path.join(root, 'release');
const installerTarget = path.join(releaseDir, installerName);
const checksumTarget = `${installerTarget}.sha256`;
const notesTarget = path.join(releaseDir, 'RELEASE_NOTES.md');
const feedTarget = path.join(releaseDir, 'latest.json');

if (!fs.existsSync(installerSource)) {
  throw new Error(`Missing ${installerSource}. Run npm run build:installer first.`);
}

fs.mkdirSync(releaseDir, { recursive: true });
fs.copyFileSync(installerSource, installerTarget);

const hash = crypto.createHash('sha256').update(fs.readFileSync(installerTarget)).digest('hex');
fs.writeFileSync(checksumTarget, `${hash}  ${installerName}\n`, 'utf8');

if (!fs.existsSync(notesTarget)) {
  fs.writeFileSync(
    notesTarget,
    `# AETHER ${version}\n\n- Stable desktop build.\n- Verified installer checksum: \`${hash}\`\n`,
    'utf8'
  );
}
const notes = fs.readFileSync(notesTarget, 'utf8');

const feed = {
  version,
  tag: `v${version}`,
  name: `AETHER ${version}`,
  body: notes,
  published_at: new Date().toISOString(),
  assets: [
    {
      name: installerName,
      url: installerName,
      size: fs.statSync(installerTarget).size,
      digest: `sha256:${hash}`,
    },
    {
      name: `${installerName}.sha256`,
      url: `${installerName}.sha256`,
      size: fs.statSync(checksumTarget).size,
      sha256: hash,
    },
  ],
};

fs.writeFileSync(feedTarget, JSON.stringify(feed, null, 2) + '\n', 'utf8');

console.log('RELEASE_DIR ' + releaseDir);
console.log('INSTALLER ' + installerTarget);
console.log('SHA256 ' + hash);
console.log('FEED ' + feedTarget);
