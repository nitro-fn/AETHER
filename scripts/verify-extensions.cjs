// Verifies generated Chrome Web Store extension packages.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const extensionsRoot = path.join(root, 'extensions');
const zipRoot = path.join(root, 'dist-extensions');

const requiredFiles = [
  'manifest.json',
  'popup.html',
  'popup.js',
  'style.css',
  'README.md',
  'icons/icon16.png',
  'icons/icon32.png',
  'icons/icon48.png',
  'icons/icon128.png',
];

const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function zipNames(buffer) {
  assert(buffer.readUInt32LE(0) === 0x04034b50, 'ZIP has no local file header');

  let eocd = -1;
  for (let i = buffer.length - 22; i >= 0; i -= 1) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  assert(eocd >= 0, 'ZIP has no end-of-central-directory record');

  const count = buffer.readUInt16LE(eocd + 10);
  let cursor = buffer.readUInt32LE(eocd + 16);
  const names = [];

  for (let i = 0; i < count; i += 1) {
    assert(buffer.readUInt32LE(cursor) === 0x02014b50, 'ZIP central header corrupt at entry ' + i);
    const nameLength = buffer.readUInt16LE(cursor + 28);
    const extraLength = buffer.readUInt16LE(cursor + 30);
    const commentLength = buffer.readUInt16LE(cursor + 32);
    names.push(buffer.slice(cursor + 46, cursor + 46 + nameLength).toString('utf8'));
    cursor += 46 + nameLength + extraLength + commentLength;
  }

  return names;
}

function compileJavaScript(source, label) {
  try {
    // eslint-disable-next-line no-new-func
    new Function(source);
  } catch (error) {
    throw new Error(label + ' syntax error: ' + error.message);
  }
}

const ids = fs.readdirSync(extensionsRoot, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();

assert(ids.length >= 10, 'Expected at least 10 extensions, found ' + ids.length);

const catalogPath = path.join(extensionsRoot, 'catalog.json');
assert(fs.existsSync(catalogPath), 'extensions/catalog.json missing');
const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
assert(catalog.version === 1, 'Store catalog version mismatch');
assert(Array.isArray(catalog.items), 'Store catalog items missing');
assert(catalog.items.length === ids.length, 'Store catalog item count mismatch');
assert(
  catalog.items.map((item) => item.id).sort().join(',') === ids.join(','),
  'Store catalog IDs do not match generated extension folders'
);

const seenNames = new Set();

for (const id of ids) {
  const dir = path.join(extensionsRoot, id);

  for (const file of requiredFiles) {
    assert(fs.existsSync(path.join(dir, file)), id + ' missing ' + file);
  }

  const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  assert(manifest.manifest_version === 3, id + ' is not Manifest V3');
  assert(manifest.name && manifest.description, id + ' has incomplete store metadata');

  const catalogItem = catalog.items.find((item) => item.id === id);
  assert(catalogItem, id + ' missing from store catalog');
  assert(catalogItem.name === manifest.name, id + ' catalog name mismatch');
  assert(catalogItem.description === manifest.description, id + ' catalog description mismatch');
  assert(catalogItem.sourcePath === 'extensions/' + id, id + ' catalog source path mismatch');
  assert(catalogItem.zipPath === 'dist-extensions/' + id + '.zip', id + ' catalog ZIP path mismatch');
  assert(Array.isArray(catalogItem.features) && catalogItem.features.length > 0, id + ' catalog features missing');
  assert(typeof catalogItem.privacy === 'string' && catalogItem.privacy.length > 0, id + ' catalog privacy text missing');
  assert(!seenNames.has(manifest.name), id + ' duplicates extension name ' + manifest.name);
  seenNames.add(manifest.name);

  assert(manifest.action && manifest.action.default_popup === 'popup.html', id + ' has no popup action');
  assert(manifest.icons && typeof manifest.icons === 'object', id + ' icon map missing');
  assert(manifest.icons['128'] === 'icons/icon128.png', id + ' has no 128px icon');

  if (manifest.background) {
    assert(manifest.background.service_worker === 'background.js', id + ' service worker path mismatch');
    assert(fs.existsSync(path.join(dir, 'background.js')), id + ' missing background.js');
    compileJavaScript(fs.readFileSync(path.join(dir, 'background.js'), 'utf8'), id + '/background.js');
  }

  for (const size of [16, 32, 48, 128]) {
    const icon = fs.readFileSync(path.join(dir, 'icons', 'icon' + size + '.png'));
    assert(icon.slice(0, 8).equals(pngSignature), id + ' icon' + size + '.png is not a PNG');
  }

  const html = fs.readFileSync(path.join(dir, 'popup.html'), 'utf8');
  assert(html.includes('style.css'), id + ' popup.html does not load style.css');
  assert(html.includes('popup.js'), id + ' popup.html does not load popup.js');

  compileJavaScript(fs.readFileSync(path.join(dir, 'popup.js'), 'utf8'), id + '/popup.js');

  const zipPath = path.join(zipRoot, id + '.zip');
  assert(fs.existsSync(zipPath), id + ' upload ZIP missing');
  const names = zipNames(fs.readFileSync(zipPath));
  assert(names.includes('manifest.json'), id + ' ZIP has no manifest.json');
  assert(names.includes('popup.html'), id + ' ZIP has no popup.html');
  assert(names.includes('icons/icon128.png'), id + ' ZIP has no 128px icon');
}

const pack = fs.readFileSync(path.join(zipRoot, 'aether-extension-store-pack.zip'));
const packNames = zipNames(pack);
assert(packNames.includes('CATALOG.md'), 'Store pack has no catalog');
for (const id of ids) {
  assert(packNames.includes(id + '.zip'), 'Store pack missing ' + id + '.zip');
}

console.log('Verified ' + ids.length + ' extensions, ' + ids.length + ' upload ZIPs, and the store pack.');
