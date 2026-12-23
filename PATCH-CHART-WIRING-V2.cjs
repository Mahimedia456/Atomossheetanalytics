#!/usr/bin/env node
// Targeted, repeatable repair for an already installed Private Chart Settings V1.
// Runs only on staging copies; the safety installer owns backups / rollback.
const fs = require('node:fs');
const path = require('node:path');
const root = process.cwd();
const files = {
  card: 'frontend/src/components/ChartCard.jsx',
  selected: 'frontend/src/components/SelectedChart.jsx',
  global: 'frontend/src/pages/reports/rma/GlobalRmaPage.jsx',
  context: 'frontend/src/context/ChartSettingsContext.jsx',
  catalog: 'frontend/src/services/chartSettingsCatalog.js',
  page: 'frontend/src/pages/private/ChartSettingsPage.jsx',
  main: 'frontend/src/main.jsx',
  app: 'frontend/src/App.jsx',
  backend: 'backend/src/routes/chartSettingsRoutes.js'
};
function read(key) {
  const f=path.join(root,files[key]);
  if(!fs.existsSync(f))throw new Error('Required file is missing: '+files[key]+'; install the previous private-chart-settings patch first.');
  return fs.readFileSync(f,'utf8');
}
function write(key,source){fs.writeFileSync(path.join(root,files[key]),source,'utf8')}
function replaceOne(source,find,replacement,file){
  if(!source.includes(find))throw new Error('Safe patch anchor missing in '+file+': '+find.slice(0,110));
  return source.replace(find,replacement);
}
const selected = read('selected');
const card = read('card');
const global = read('global');
read('context');read('catalog');read('page');read('main');read('app');read('backend');
if(!selected.includes('export function chartData')||!card.includes('SelectedChart')){
  throw new Error('Existing chart-selection system not found. No files changed.');
}
const signature='ATOMOS_CHART_DATA_WIRING_V2';
if([selected,card,global].every(x=>x.includes(signature))){
  console.log('CHART_WIRING_V2_ALREADY_APPLIED');process.exit(0);
}
if([selected,card,global].some(x=>x.includes(signature))){
  throw new Error('Partial V2 installation detected. Manual reconciliation required; no files changed.');
}
const payload=fs.readFileSync(path.join(__dirname,'SelectedChart.V2.jsx'),'utf8');
const cardCRLF = card.includes('\r\n');
const globalCRLF = global.includes('\r\n');
let newCard = card.replace(/\r\n/g,'\n');
newCard=replaceOne(newCard,'  children,\n  limit = "10",','  children,\n  data: chartSourceData,\n  limit = "10",',files.card);
newCard=replaceOne(newCard,"const count = selectedMode === 'horizontal' ? chartData(children)?.rows?.length || 0 : 0;",
  "const meta = selectedMode === 'horizontal' ? chartData(children, chartSourceData) : null;\n  const count = meta?.rows?.length || 0;\n  const seriesCount = meta?.series?.length || 1;",files.card);
newCard=replaceOne(newCard,'count * 47 + 85','count * (seriesCount > 1 ? 32 * seriesCount + 18 : 47) + 85',files.card);
newCard=replaceOne(newCard,"<SelectedChart mode={selectedMode}>{children}</SelectedChart>",
  "<SelectedChart key={selectedMode} mode={selectedMode} data={chartSourceData}>{children}</SelectedChart>",files.card);
newCard+='\n// '+signature+'\n';

let newGlobal = global.replace(/\r\n/g,'\n');
const anchorStatus = /(<ChartCard\s+title="RMA by Status"\s+)(subtitle=)/;
const anchorType = /(<ChartCard\s+title="RMA by Type"\s+)(subtitle=)/;
if(!anchorStatus.test(newGlobal)||!anchorType.test(newGlobal))throw new Error('RMA Status/Type ChartCard anchors not found; refuse to alter dashboard.');
newGlobal=newGlobal.replace(anchorStatus,'$1data={rmaStatusRows}\n          $2');
newGlobal=newGlobal.replace(anchorType,'$1data={rmaTypeRows}\n          $2');
newGlobal+='\n// '+signature+'\n';
const newSelected = payload+'\n// '+signature+'\n';
// No source modifications before all anchors validated.
write('selected',newSelected);
write('card',cardCRLF ? newCard.replace(/\n/g,'\r\n') : newCard);
write('global',globalCRLF ? newGlobal.replace(/\n/g,'\r\n') : newGlobal);
console.log('CHART_WIRING_V2_PATCH_PASS: selected-chart engine + ChartCard + Global RMA data bindings');
