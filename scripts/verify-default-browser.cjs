// Focused verification for Windows default-browser registration.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const root = path.join(__dirname, '..');
const version = require(path.join(root, 'package.json')).version;
const downloads = path.join(process.env.USERPROFILE || path.join(root, '..'), 'Downloads');
const installer = path.join(downloads, `Aether-Setup-${version}.exe`);
const hashTool = path.join(root, 'tools', 'UserChoiceLatestHash.exe');
const progId = 'AetherHTML';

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

function verifyHash(assoc) {
  assert(fs.existsSync(hashTool), `hash helper present: ${hashTool}`);
  const res = run(hashTool, ['-verify', assoc]);
  const output = `${res.stdout || ''}${res.stderr || ''}`;
  assert(res.status === 0 && /match:\s*true/i.test(output), `signed UserChoiceLatest hash valid for ${assoc}`);
}

assert(fs.existsSync(installer), `installer present: ${installer}`);

const status = run(installer, ['/default-browser-status']);
assert(status.status === 0, 'installer status command succeeds');
assert((status.stdout || '').trim() === '1', 'installer reports Aether as default browser');

for (const assoc of ['http', 'https', '.html', '.htm']) {
  assert(readChoiceProgId(assoc) === progId, `${assoc} UserChoiceLatest ProgId is ${progId}`);
  verifyHash(assoc);
}

const command = run('reg', ['query', `HKCU\\Software\\Classes\\${progId}\\shell\\open\\command`, '/ve']);
assert(command.status === 0 && /Aether\.exe/i.test(command.stdout || ''), 'AetherHTML open command points at Aether.exe');

const registered = run('reg', ['query', 'HKCU\\Software\\RegisteredApplications', '/v', 'Aether']);
assert(registered.status === 0 && /Software\\Aether\\Capabilities/i.test(registered.stdout || ''), 'Aether registered in RegisteredApplications');

console.log('Default browser verification passed.');
