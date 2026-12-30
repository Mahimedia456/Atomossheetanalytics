'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = __dirname;
const backups = path.join(root, 'ATOMOS-GRAPH-VISIBILITY-BACKUPS');
const requested = process.argv[2];
const sha = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
if (!fs.existsSync(backups)) { console.error('No backups found.'); process.exit(1); }
const available = fs.readdirSync(backups, { withFileTypes: true }).filter(x => x.isDirectory()).map(x => x.name).sort().reverse();
let selected;
if (requested) {
  if (!available.includes(requested)) { console.error('Backup snapshot does not exist: ' + requested); process.exit(1); }
  selected = requested;
} else {
  selected = available.find(name => {
    const file = path.join(backups, name, 'manifest.json');
    if (!fs.existsSync(file)) return false;
    const manifest = JSON.parse(fs.readFileSync(file, 'utf8'));
    return manifest.status === 'success';
  });
}
if (!selected) { console.error('No completed installation backup found.'); process.exit(1); }
const folder = path.join(backups, selected);
const manifest = JSON.parse(fs.readFileSync(path.join(folder, 'manifest.json'), 'utf8'));
if (manifest.status !== 'success') { console.error('Only completed installations can be restored.'); process.exit(1); }
for (const file of manifest.paths) {
  const target = path.join(root, file.path);
  if (!fs.existsSync(target) || sha(target) !== file.after) {
    console.error('Refusing rollback: file changed since installation: ' + file.path);
    console.error('Your new edits are preserved. Use the backup manually to resolve the conflict.');
    process.exit(1);
  }
}
for (const file of manifest.paths) {
  const target = path.join(root, file.path);
  if (file.existed) {
    fs.copyFileSync(path.join(folder, 'original', file.path), target);
    if (sha(target) !== file.before) { console.error('Restore checksum mismatch: ' + file.path); process.exit(1); }
  } else fs.rmSync(target);
}
manifest.status = 'manually_rolled_back';
fs.writeFileSync(path.join(folder, 'manifest.json'), JSON.stringify(manifest, null, 2));
console.log('ATOMOS_GRAPH_VISIBILITY_ROLLBACK_PASS snapshot=' + selected);
