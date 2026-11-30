// Packages the built Aether app into a single custom-UI installer executable.
// Run after `npm run build`.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');

const root = path.join(__dirname, '..');
const version = require(path.join(root, 'package.json')).version;
const build = path.join(root, 'build');
const appDir = path.join(build, 'app');
const electronDist = path.join(root, 'node_modules', 'electron', 'dist');
const framework = path.join(process.env.WINDIR || 'C:\\Windows', 'Microsoft.NET', 'Framework64', 'v4.0.30319');
const csc = path.join(framework, 'csc.exe');
const downloads = path.join(process.env.USERPROFILE || path.join(root, '..'), 'Downloads');
const output = path.join(downloads, `Aether-Setup-${version}.exe`);

const refs = ['System.dll', 'System.Core.dll', 'System.Drawing.dll', 'System.Windows.Forms.dll',
  'System.IO.Compression.dll', 'System.IO.Compression.FileSystem.dll']
  .map((r) => `/r:${path.join(framework, r)}`);

function run(cmd, args, opts = {}) {
  const res = spawnSync(cmd, args, { cwd: root, stdio: 'inherit', shell: false, ...opts });
  if (res.status !== 0) throw new Error(`Failed (${res.status}): ${cmd} ${args.join(' ')}`);
}

function rm(p) {
  if (fs.existsSync(p)) fs.rmSync(p, { recursive: true, force: true });
}

function copy(src, dst) {
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.cpSync(src, dst, { recursive: true, force: true });
}

function size(p) {
  return (fs.statSync(p).size / 1024 / 1024).toFixed(1) + ' MB';
}

function sha(p) {
  return crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
}

console.log('[1/6] Verifying build output');
for (const f of ['dist/index.html', 'dist-electron/main.js', 'assets/icon.png', 'tools/UserChoiceLatestHash.exe']) {
  if (!fs.existsSync(path.join(root, f))) throw new Error(`Missing ${f} — run npm run build first`);
}

console.log('[2/6] Generating Aether.ico');
fs.mkdirSync(build, { recursive: true });
run('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', 'scripts/make-ico.ps1']);

console.log('[3/6] Assembling application tree');
rm(appDir);
fs.mkdirSync(appDir, { recursive: true });
copy(electronDist, appDir);
for (const junk of ['debug.log', 'electron.exe']) {
  const p = path.join(appDir, junk);
  if (fs.existsSync(p)) fs.rmSync(p, { force: true });
}
const defaultAsar = path.join(appDir, 'resources', 'default_app.asar');
if (fs.existsSync(defaultAsar)) fs.rmSync(defaultAsar, { force: true });

copy(path.join(electronDist, 'electron.exe'), path.join(appDir, 'Aether.exe'));

const packagedApp = path.join(appDir, 'resources', 'app');
fs.mkdirSync(packagedApp, { recursive: true });
copy(path.join(root, 'dist'), path.join(packagedApp, 'dist'));
copy(path.join(root, 'dist-electron'), path.join(packagedApp, 'dist-electron'));
copy(path.join(root, 'assets'), path.join(packagedApp, 'assets'));
copy(path.join(root, 'extensions'), path.join(packagedApp, 'extensions'));
copy(path.join(root, 'dist-extensions'), path.join(packagedApp, 'dist-extensions'));
fs.writeFileSync(path.join(packagedApp, 'package.json'), JSON.stringify({
  name: 'aether-browser',
  version,
  description: 'AETHER — Chromium shell with Aegis Shield',
  main: 'dist-electron/main.js',
}, null, 2) + '\n');

console.log('[4/6] Branding Aether.exe resources');
run(csc, ['/nologo', '/target:exe', '/platform:anycpu', '/optimize+',
  `/out:${path.join(build, 'IconPatch.exe')}`, path.join('installer', 'IconPatch.cs')]);
run(path.join(build, 'IconPatch.exe'), [path.join(appDir, 'Aether.exe'), path.join(build, 'aether.ico')]);

console.log('[5/6] Compressing local payload');
const payload = path.join(build, 'payload.zip');
if (fs.existsSync(payload)) fs.rmSync(payload, { force: true });
const ps = `
Add-Type -AssemblyName System.IO.Compression.FileSystem
[System.IO.Compression.ZipFile]::CreateFromDirectory(
  '${appDir.replace(/'/g, "''")}',
  '${payload.replace(/'/g, "''")}',
  [System.IO.Compression.CompressionLevel]::Optimal,
  $false)
`;
run('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', ps]);

console.log('[6/6] Compiling custom installer');
run(csc, ['/nologo', '/target:winexe', '/platform:anycpu', '/optimize+',
  `/out:${output}`, `/win32icon:${path.join(build, 'aether.ico')}`,
  `/resource:${payload},AetherInstaller.payload.zip`,
  `/resource:${path.join(build, 'aether.ico')},AetherInstaller.aether.ico`,
  `/resource:${path.join(root, 'tools', 'UserChoiceLatestHash.exe')},AetherInstaller.uclhash.exe`,
  ...refs,
  path.join('installer', 'Setup.cs')]);

console.log('INSTALLER ' + output);
console.log('SIZE ' + size(output));
console.log('PAYLOAD ' + size(payload) + ' / app tree ' + size(path.join(appDir, 'Aether.exe')));
console.log('SHA256 ' + sha(output));
