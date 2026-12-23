#!/usr/bin/env node
const fs = require('node:fs');
const path = require('node:path');
const root = process.cwd();
const payload = path.join(__dirname, 'payload');
const MARKER = 'ATOMOS_OWNER_SETTINGS_3TABS_V1';
const exists = (p) => fs.existsSync(path.join(root, p));
function read(p) { if (!exists(p)) throw Error('Required source missing: ' + p); return fs.readFileSync(path.join(root,p),'utf8'); }
function write(p,text) { const file = path.join(root,p); fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,text,'utf8'); }
const source = (p) => fs.readFileSync(path.join(payload,p),'utf8');
function replaceOne(text, find, replacement, name) {
  if (!text.includes(find)) throw Error(`Safe patch anchor missing in ${name}: ${find.slice(0,90)}`);
  return text.replace(find, replacement);
}
function preserveEndings(updated, original) {
  return original.includes('\r\n') ? updated.replace(/\r?\n/g,'\r\n') : updated;
}
const paths = {
  backend: 'backend/src/routes/chartSettingsRoutes.js',
  service: 'backend/src/services/chartValueSettingsService.js',
  frontendApi: 'frontend/src/services/chartValueSettingsApi.js',
  context: 'frontend/src/context/ChartSettingsContext.jsx',
  card: 'frontend/src/components/ChartCard.jsx',
  selected: 'frontend/src/components/SelectedChart.jsx',
  global: 'frontend/src/pages/reports/rma/GlobalRmaPage.jsx',
  owner: 'frontend/src/pages/private/OwnerSettingsPage.jsx',
  values: 'frontend/src/pages/private/ValueSettingsPage.jsx',
  app: 'frontend/src/App.jsx',
  header: 'frontend/src/layouts/AppLayout.jsx',
  login: 'frontend/src/pages/auth/LoginPage.jsx',
  landing: 'frontend/src/services/moduleControlsApi.js',
};
const required = ['backend','context','card','selected','global','app','header'];
for (const key of required) read(paths[key]);
for (const key of ['service','frontendApi','owner','values']) {
  if (exists(paths[key]) && !read(paths[key]).includes(MARKER))
    throw Error('Refusing to overwrite existing custom file: '+paths[key]);
}
const oldApp=read(paths.app);
const oldHeader=read(paths.header);
const oldBackend=read(paths.backend);
const oldGlobal=read(paths.global);
const oldCard=read(paths.card);
const oldSelected=read(paths.selected);
const oldLogin=read(paths.login);
const oldLanding=read(paths.landing);

// Stage all modifications in memory; no file touched unless EVERY anchor matches.
const next = {};
let backend = oldBackend;
if (!backend.includes("chartValueSettingsService.js")) {
  const insertion = `import { chartValueStorageReady, readChartValueLimits, saveChartValueLimit } from '../services/chartValueSettingsService.js';\n`;
  backend=insertion+backend;
  const anchor='export default router;';
  const routes=`\n// Private value-limit configuration: all users may read the applied limit; owner alone may update it.\nrouter.get('/values', requireAuth, async (req,res) => {\n  try {\n    res.setHeader('Cache-Control','private, no-store');\n    res.json({ ok:true, limits:await readChartValueLimits(), storageReady:chartValueStorageReady() });\n  } catch (error) { res.status(503).json({ ok:false,message:'Chart value controls temporarily unavailable.' }); }\n});\nrouter.put('/values', requireAuth, requirePrivateOwner, async (req,res) => {\n  try {\n    const limits=await saveChartValueLimit(req.body?.key, req.body?.limit);\n    res.setHeader('Cache-Control','private, no-store');\n    res.json({ ok:true,limits,storageReady:chartValueStorageReady() });\n  } catch (error) { res.status(error.status||503).json({ ok:false,message:error.message||'Could not save chart value limit.' }); }\n});\n`;
  backend=replaceOne(backend,anchor,routes+anchor,paths.backend);
}
next[paths.backend]=preserveEndings(backend,oldBackend);

let app=oldApp;
if (!app.includes('OwnerSettingsPage')) {
  app=replaceOne(app,'import ChartSettingsPage from "./pages/private/ChartSettingsPage";',
    'import ChartSettingsPage from "./pages/private/ChartSettingsPage";\nimport OwnerSettingsPage from "./pages/private/OwnerSettingsPage";',paths.app);
  const chartRoute=/<Route\s+path="\/private\/charts"\s+element=\{<ChartSettingsPage\s*\/>\}\s*\/>/;
  if (!chartRoute.test(app))throw Error('Missing private Chart Settings route in '+paths.app);
  app=app.replace(chartRoute,'$&\n        <Route path="/private/settings" element={<OwnerSettingsPage />} />');
}
// Existing bookmarks still work, but the unified owner Settings page becomes the destination.
app=app.replace(/(<Route\s+path="\/private\/modules"\s+element=)\{<ModuleControlsPage\s*\/>\}/,
  '$1{<Navigate to="/private/settings?tab=modules" replace />}');
app=app.replace(/(<Route\s+path="\/private\/charts"\s+element=)\{<ChartSettingsPage\s*\/>\}/,
  '$1{<Navigate to="/private/settings?tab=charts" replace />}');
next[paths.app]=preserveEndings(app,oldApp);

let login=oldLogin;
if (login.includes('/private/modules')) login=login.replaceAll('/private/modules','/private/settings?tab=modules');
next[paths.login]=preserveEndings(login,oldLogin);
let landing=oldLanding;
if (landing.includes('if (user?.role === "owner") return "/private/modules";')) {
  landing=landing.replace('if (user?.role === "owner") return "/private/modules";','if (user?.role === "owner") return "/private/settings?tab=modules";');
} else if(!landing.includes('return "/private/settings?tab=modules"')) throw Error('Owner landing route anchor not found.');
next[paths.landing]=preserveEndings(landing,oldLanding);

let header=oldHeader;
if (!header.includes('title: "Settings", path: "/private/settings"')) {
  const old=`filtered.push({ title: "Module Control", path: "/private/modules" });\n      filtered.push({ title: "Chart Settings", path: "/private/charts" });`;
  header=replaceOne(header,old,'filtered.push({ title: "Settings", path: "/private/settings" });',paths.header);
}
next[paths.header]=preserveEndings(header,oldHeader);

let global=oldGlobal.replace(/\r\n/g,'\n');
for (const [title, data] of [['RMA by Status','rmaStatusRows'],['RMA by Type','rmaTypeRows']]) {
  const escaped=title.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  const anchor=new RegExp('(<ChartCard\\s+title="'+escaped+'")((?:\\s+|\\n)[\\s\\S]{0,180}?)subtitle=');
  if (!anchor.test(global))throw Error('Missing Global RMA chart title: '+title);
  const found=global.match(anchor);
  if (!found[2].includes('data={'+data+'}'))global=global.replace(anchor,`$1\n          data={${data}}$2subtitle=`);
}
next[paths.global]=preserveEndings(global,oldGlobal);

// Update the chart adapter if this is V1. V2 already handles Recharts source data correctly.
if (!oldSelected.includes('ATOMOS_CHART_DATA_WIRING_V2')) {
  if (!oldSelected.includes('export function chartData') || !oldSelected.includes('export default function SelectedChart'))
    throw Error('Expected existing chart adapter not found; refusing replacement.');
  next[paths.selected]=preserveEndings(source('SelectedChart.V2.jsx')+'\n// ATOMOS_CHART_DATA_WIRING_V2\n',oldSelected);
} else next[paths.selected]=oldSelected;
if (!oldCard.includes('export default function ChartCard') || !oldCard.includes('useChartSettings') || !oldCard.includes('SelectedChart'))
  throw Error('Expected private chart-enabled ChartCard missing; refusing to change it.');
next[paths.card]=preserveEndings(source('ChartCard.jsx')+'\n// '+MARKER+'\n',oldCard);
next[paths.context]=preserveEndings(source('ChartSettingsContext.jsx')+'\n// '+MARKER+'\n',read(paths.context));
for(const [key,file] of [['service','chartValueSettingsService.js'],['frontendApi','chartValueSettingsApi.js'],['owner','OwnerSettingsPage.jsx'],['values','ValueSettingsPage.jsx']]) {
  next[paths[key]]=source(file)+'\n// '+MARKER+'\n';
}

for(const [p,txt] of Object.entries(next)) {
  if (!exists(p) || read(p)!==txt) write(p,txt);
}
console.log('ATOMOS_OWNER_SETTINGS_3TABS_SOURCE_PATCH_PASS');
