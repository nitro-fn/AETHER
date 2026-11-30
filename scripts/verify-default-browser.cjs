// Focused verification for Windows default-browser capability and registration.
// The final UserChoice write belongs to Windows Settings, so this checks the
// installer can register and offer Aether and that live association hashes are valid.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const root = path.join(__dirname, '..');
const version = require(path.join(root, 'package.json')).version;
const downloads = path.join(process.env.USERPROFILE || path.join(root, '..'), 'Downloads');
const installer = path.join(downloads, `Aether-Setup-${version}.exe`);
const hashTool = path.join(root, 'tools', 'UserChoiceLatestHash.exe');
const progId = 'AetherHTML';
const localAppData = process.env.LOCALAPPDATA || path.join(process.env.USERPROFILE || root, 'AppData', 'Local');
const appExeCandidates = [
  process.env.AETHER_EXE,
  path.join(localAppData, 'Programs', 'Aether', 'Aether.exe'),
  path.join(root, 'build', 'app', 'Aether.exe'),
].filter(Boolean);
const appExe = appExeCandidates.find((candidate) => fs.existsSync(candidate));

function run(cmd, args) {
  return spawnSync(cmd, args, { encoding: 'utf8', windowsHide: true });
}

function assert(ok, message) {
  if (!ok) throw new Error(message);
  console.log(`PASS ${message}`);
}

function choicePath(assoc) {
  if (assoc.startsWith('.')) {
    return `HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\FileExts\\${assoc}\\UserChoiceLatest`;
  }
  return `HKCU\\Software\\Microsoft\\Windows\\Shell\\Associations\\UrlAssociations\\${assoc}\\UserChoiceLatest`;
}

function readChoiceProgId(assoc) {
  const res = run('reg', ['query', choicePath(assoc), '/s']);
  const match = (res.stdout || '').match(/ProgId\s+REG_SZ\s+(\S+)/i);
  return match ? match[1] : null;
}

function readHashVerification(assoc) {
  assert(fs.existsSync(hashTool), `hash helper present: ${hashTool}`);
  const res = run(hashTool, ['-verify', assoc]);
  const output = `${res.stdout || ''}${res.stderr || ''}`;
  const match = output.match(/match:\s*(true|false)/i);
  return {
    available: Boolean(match),
    valid: match ? match[1].toLowerCase() === 'true' : false,
    output,
  };
}

assert(fs.existsSync(installer), `installer present: ${installer}`);
assert(Boolean(appExe), `Aether executable present: ${appExeCandidates.join(' | ')}`);

const status = run(installer, ['/default-browser-status']);
assert(status.status === 0, 'installer status command succeeds');
const initialStatus = (status.stdout || '').trim();
assert(initialStatus === '0' || initialStatus === '1', `installer reports a valid default state: ${initialStatus}`);

if (initialStatus !== '1') {
  const setDefault = run(installer, ['/set-default', appExe]);
  assert(setDefault.status === 0, 'installer offers Aether through the Windows default-apps flow');
  const afterStatus = run(installer, ['/default-browser-status']);
  assert(afterStatus.status === 0, 'installer status command succeeds after set-default');
  assert(['0', '1'].includes((afterStatus.stdout || '').trim()), 'installer reports a valid state after set-default');
}

const command = run('reg', ['query', `HKCU\\Software\\Classes\\${progId}\\shell\\open\\command`, '/ve']);
assert(command.status === 0 && /Aether\.exe/i.test(command.stdout || ''), 'AetherHTML open command points at Aether.exe');

const registered = run('reg', ['query', 'HKCU\\Software\\RegisteredApplications', '/v', 'Aether']);
assert(registered.status === 0 && /Software\\Aether\\Capabilities/i.test(registered.stdout || ''), 'Aether registered in RegisteredApplications');

const startMenu = run('reg', ['query', 'HKCU\\Software\\Clients\\StartMenuInternet\\Aether\\shell\\open\\command', '/ve']);
assert(startMenu.status === 0 && /Aether\.exe/i.test(startMenu.stdout || ''), 'Aether registered as a Start Menu internet client');

const appPath = run('reg', ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\App Paths\\Aether.exe', '/ve']);
assert(appPath.status === 0 && /Aether\.exe/i.test(appPath.stdout || ''), 'Aether App Path resolvable');

let validHashes = 0;
for (const assoc of ['http', 'https', '.html', '.htm']) {
  const currentProgId = readChoiceProgId(assoc);
  const hash = readHashVerification(assoc);
  if (hash.available) {
    assert(hash.valid, `signed UserChoiceLatest hash valid for ${assoc}`);
    validHashes += 1;
  }
  if (currentProgId === progId) {
    assert(hash.available && hash.valid, `Aether association hash valid for ${assoc}`);
  }
  console.log(`INFO ${assoc} current ProgId: ${currentProgId || 'none'}`);
}
assert(validHashes >= 1, 'at least one signed UserChoiceLatest association hash verifies');

console.log('Default browser capability verification passed.');
