'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const root = __dirname;
const backupRoot = path.join(root, 'ATOMOS-GRAPH-VISIBILITY-BACKUPS');
const changedPaths = [
  'backend/src/services/chartVisibilityService.js',
  'backend/src/routes/chartSettingsRoutes.js',
  'frontend/src/services/chartVisibilityApi.js',
  'frontend/src/context/ChartSettingsContext.jsx',
  'frontend/src/components/ChartCard.jsx',
  'frontend/src/pages/private/ChartVisibilityPage.jsx',
  'frontend/src/pages/private/OwnerSettingsPage.jsx',
];
const allowedNew = new Set([
  'backend/src/services/chartVisibilityService.js',
  'frontend/src/services/chartVisibilityApi.js',
  'frontend/src/pages/private/ChartVisibilityPage.jsx',
]);
const sha = p => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const stamp = () => new Date().toISOString().replace(/[-:T.Z]/g, '').slice(0, 14) + '-' + crypto.randomBytes(4).toString('hex');
const backup = path.join(backupRoot, stamp());
const manifestFile = path.join(backup, 'manifest.json');
const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'atomos-graph-visibility-'));
const buildRel = '../.atomos-graph-visibility-build-' + crypto.randomBytes(5).toString('hex');
const buildPath = path.resolve(root, 'frontend', buildRel);
let manifest = { version: 1, status: 'starting', createdAt: new Date().toISOString(), paths: [] };
let applied = false;
function persist() {
  fs.mkdirSync(backup, { recursive: true });
  fs.writeFileSync(manifestFile, JSON.stringify(manifest, null, 2));
}
function run(bin, args, opts = {}) {
  const r = spawnSync(bin, args, { stdio: 'inherit', shell: false, windowsHide: true, ...opts });
  if (r.error) throw r.error;
  if (r.status !== 0) throw Error(bin + ' failed with exit code ' + r.status);
}
function restore() {
  const errors = [];
  for (const entry of manifest.paths) {
    const target = path.join(root, entry.path);
    try {
      if (entry.existed) {
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.copyFileSync(path.join(backup, 'original', entry.path), target);
        if (sha(target) !== entry.before) throw Error('SHA256 restore mismatch');
      } else if (fs.existsSync(target)) fs.rmSync(target);
    } catch (error) { errors.push(entry.path + ': ' + error.message); }
  }
  return errors;
}
try {
  console.log('ATOMOS GRAPH VISIBILITY | safe apply and verify');
  for (const rel of changedPaths) {
    if (!allowedNew.has(rel) && !fs.existsSync(path.join(root, rel))) throw Error('Missing required project source: ' + rel);
  }
  fs.mkdirSync(backup, { recursive: true });
  for (const rel of changedPaths) {
    const src = path.join(root, rel);
    const target = path.join(stage, rel);
    const existed = fs.existsSync(src);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    if (existed) {
      const snapshot = path.join(backup, 'original', rel);
      fs.mkdirSync(path.dirname(snapshot), { recursive: true });
      fs.copyFileSync(src, snapshot);
      fs.copyFileSync(src, target);
    }
    manifest.paths.push({ path: rel, existed, before: existed ? sha(src) : null, after: null });
  }
  manifest.status = 'backed_up'; persist();
  console.log('[1/4] Validating patch on staged source...');
  run(process.execPath, [path.join(root, 'PATCH-GRAPH-VISIBILITY.cjs'), stage, path.join(root, 'payload')]);
  for (const entry of manifest.paths) {
    const target = path.join(stage, entry.path);
    if (!fs.existsSync(target)) throw Error('Patched file missing from stage: ' + entry.path);
    entry.after = sha(target);
  }
  const dirty = manifest.paths.filter(x => x.before !== x.after);
  if (dirty.length === 0) {
    manifest.status = 'already_applied'; persist();
    console.log('ATOMOS_GRAPH_VISIBILITY_ALREADY_APPLIED');
    process.exit(0);
  }
  for (const entry of manifest.paths) {
    const target = path.join(root, entry.path), exists = fs.existsSync(target);
    if (exists !== entry.existed || (exists && sha(target) !== entry.before)) throw Error('Source changed during staging: ' + entry.path);
  }
  console.log(`[2/4] Applying ${dirty.length} source file(s) with SHA256 backups...`);
  applied = true;
  for (const entry of dirty) {
    const target = path.join(root, entry.path);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(path.join(stage, entry.path), target);
  }
  manifest.status = 'applied_verifying'; persist();
  console.log('[3/4] Backend JavaScript syntax and Vite production build...');
  for (const rel of changedPaths.filter(x => x.startsWith('backend/'))) {
    run(process.execPath, ['--check', path.join(root, rel)]);
  }
  if (process.env.ATOMOS_VISIBILITY_SKIP_BUILD !== '1') {
    const frontend = path.join(root, 'frontend');
    if (!fs.existsSync(path.join(frontend, 'node_modules', 'vite'))) throw Error('frontend/node_modules/vite not found. Run npm install in frontend.');
    if (process.platform === 'win32') {
      run('cmd.exe', ['/d', '/s', '/c', `npm run build -- --outDir ${buildRel} --emptyOutDir`], { cwd: frontend });
    } else {
      run('npm', ['run', 'build', '--', '--outDir', buildRel, '--emptyOutDir'], { cwd: frontend });
    }
  }
  manifest.status = 'success'; manifest.completedAt = new Date().toISOString(); persist();
  console.log('[4/4] Source verified. frontend/dist, env, and unrelated files unchanged.');
  console.log('ATOMOS_GRAPH_VISIBILITY_BUILD_PASS');
  console.log('Rollback snapshot: ' + path.basename(backup));
} catch (error) {
  manifest.error = error.message;
  const issues = applied ? restore() : [];
  manifest.status = issues.length ? 'rollback_incomplete' : applied ? 'automatically_rolled_back' : 'preflight_failed';
  persist();
  console.error('PATCH FAILED: ' + error.message);
  if (applied) console.error(issues.length ? 'Rollback problems: ' + issues.join('; ') : 'Original files restored automatically.');
  process.exitCode = 1;
} finally {
  try { fs.rmSync(stage, { recursive: true, force: true }); } catch {}
  try { fs.rmSync(buildPath, { recursive: true, force: true }); } catch {}
}
