#!/usr/bin/env node
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const cp = require('node:child_process');
const crypto = require('node:crypto');
const root = process.cwd();
const patchRoot = __dirname;
const changed = [
  'backend/src/routes/chartSettingsRoutes.js',
  'backend/src/services/chartValueSettingsService.js',
  'frontend/src/services/chartValueSettingsApi.js',
  'frontend/src/context/ChartSettingsContext.jsx',
  'frontend/src/components/ChartCard.jsx',
  'frontend/src/components/SelectedChart.jsx',
  'frontend/src/pages/reports/rma/GlobalRmaPage.jsx',
  'frontend/src/pages/private/OwnerSettingsPage.jsx',
  'frontend/src/pages/private/ValueSettingsPage.jsx',
  'frontend/src/App.jsx',
  'frontend/src/layouts/AppLayout.jsx',
  'frontend/src/pages/auth/LoginPage.jsx',
  'frontend/src/services/moduleControlsApi.js',
];
const supporting = [
  'frontend/src/services/chartSettingsCatalog.js',
  'frontend/src/pages/private/ModuleControlsPage.jsx',
  'frontend/src/pages/private/ChartSettingsPage.jsx',
  'frontend/src/context/ModuleControlsContext.jsx',
  'frontend/src/main.jsx',
  'backend/src/services/chartSettingsService.js',
];
const required = [...new Set([...changed.filter(p=>!p.endsWith('ValueSettingsPage.jsx') && !p.endsWith('OwnerSettingsPage.jsx') && !p.endsWith('chartValueSettingsApi.js') && !p.endsWith('chartValueSettingsService.js')), ...supporting])];
const BACKUP_FOLDER='ATOMOS-OWNER-SETTINGS-BACKUPS';
function file(rel,base=root){return path.join(base,rel)}
function sha(name){return crypto.createHash('sha256').update(fs.readFileSync(name)).digest('hex')}
function copy(from,to){fs.mkdirSync(path.dirname(to),{recursive:true});fs.copyFileSync(from,to)}
function run(executable,args,cwd){
 const result=cp.spawnSync(executable,args,{cwd,stdio:'inherit',shell:false,windowsHide:true,encoding:'utf8'});
 if(result.error)throw result.error;
 if(result.status!==0)throw Error(path.basename(executable)+' failed with exit code '+result.status);
}
function validate(base){
 const read=p=>fs.readFileSync(file(p,base),'utf8');
 const assert=(yes,message)=>{if(!yes)throw Error(message)};
 const routes=read('backend/src/routes/chartSettingsRoutes.js');
 const backend=read('backend/src/services/chartValueSettingsService.js');
 const main=read('frontend/src/App.jsx');
 const header=read('frontend/src/layouts/AppLayout.jsx');
 const card=read('frontend/src/components/ChartCard.jsx');
 const ctx=read('frontend/src/context/ChartSettingsContext.jsx');
 assert(routes.includes("router.put('/values', requireAuth, requirePrivateOwner"),'Owner-only PUT guard missing');
 assert(routes.includes("router.get('/values', requireAuth"),'Authenticated value GET missing');
 assert(backend.includes("'HSET', REDIS_KEY, key, limit"),'Atomic Redis write missing');
 assert(backend.includes("'HGETALL', REDIS_KEY"),'Redis read missing');
 assert(read('frontend/src/pages/auth/LoginPage.jsx').includes('/private/settings?tab=modules'), 'Owner login destination is not unified');
 assert(read('frontend/src/services/moduleControlsApi.js').includes('return "/private/settings?tab=modules"'), 'Owner fallback landing path is not unified');
 assert(main.includes('path="/private/settings"') && main.includes('OwnerSettingsPage'),'Private Settings route missing');
 assert(header.includes('title: "Settings", path: "/private/settings"') && !header.includes('filtered.push({ title: "Chart Settings"'),'Private header consolidation missing');
 assert(card.includes('onLimitChange(configuredLimit)') && card.includes('limitElementTree'),'ChartCard page state/data overrides missing');
 assert(ctx.includes('getChartValueLimits') && ctx.includes('updateValue'),'Chart values context missing');
 assert(read('frontend/src/pages/private/OwnerSettingsPage.jsx').includes("tab === 'values'"),'Values tab missing');
 assert(read('frontend/src/pages/private/ValueSettingsPage.jsx').includes('REPORT_CHARTS.map'),'Report-wise owner limit controls missing');
 const status=read('frontend/src/pages/reports/rma/GlobalRmaPage.jsx');
 assert(/title="RMA by Status"[\s\S]{0,180}?data=\{rmaStatusRows\}/.test(status),'Direct Global RMA Status binding missing');
 assert(/title="RMA by Type"[\s\S]{0,180}?data=\{rmaTypeRows\}/.test(status),'Direct Global RMA Type binding missing');
 for(const p of ['backend/src/routes/chartSettingsRoutes.js','backend/src/services/chartValueSettingsService.js'])run(process.execPath,['--check',file(p,base)],base);
 let ts;
 try{ts=require(path.join(root,'frontend/node_modules/typescript'))}catch{try{ts=require('typescript')}catch{}}
 if(ts){
  for(const p of changed.filter(x=>x.endsWith('.jsx'))){
   const t=ts.transpileModule(read(p),{fileName:p,reportDiagnostics:true,compilerOptions:{jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}});
   const e=(t.diagnostics||[]).filter(d=>d.category===ts.DiagnosticCategory.Error);
   if(e.length)throw Error('JSX parse error in '+p+': '+e.map(x=>ts.flattenDiagnosticMessageText(x.messageText,' ')).join('; '));
  }
  console.log('ATOMOS_OWNER_SETTINGS_JSX_PARSE_PASS');
 }
 console.log('ATOMOS_OWNER_SETTINGS_STATIC_VALIDATION_PASS');
}
function temporaryViteBuild(){
 if(process.env.ATOMOS_SETTINGS_TEST_SKIP_BUILD==='1') {console.log('TEST_ONLY_NO_BUILD');return;}
 const bin=file('frontend/node_modules/vite/bin/vite.js');
 if(!fs.existsSync(bin))throw Error('Vite not installed. Run npm install in frontend first; existing code will be restored.');
 const output=fs.mkdtempSync(path.join(os.tmpdir(),'atomos-owner-settings-dist-'));
 try{run(process.execPath,[bin,'build','--outDir',output,'--emptyOutDir'],file('frontend'))}
 finally{fs.rmSync(output,{recursive:true,force:true})}
}
function apply(){
 for(const p of required)if(!fs.existsSync(file(p)))throw Error('Required project file missing: '+p+'. Extract ZIP in project root, then retry.');
 const stage=fs.mkdtempSync(path.join(os.tmpdir(),'atomos-owner-settings-stage-'));
 let backup,manifest,mutated=false;
 try{
  for(const p of [...new Set([...required,...changed])])if(fs.existsSync(file(p)))copy(file(p),file(p,stage));
  console.log('[1/4] Dry-run patch and verify in temporary copies...');
  run(process.execPath,[file('PATCH-OWNER-SETTINGS-3TABS.cjs',patchRoot)],stage);
  validate(stage);
  const records=changed.map(p=>({path:p,originalExists:fs.existsSync(file(p)),beforeSha256:fs.existsSync(file(p))?sha(file(p)):null,afterSha256:sha(file(p,stage))}));
  if(records.every(r=>r.beforeSha256===r.afterSha256)){
    console.log('ATOMOS_OWNER_SETTINGS_ALREADY_APPLIED');return;
  }
  const id=new Date().toISOString().replace(/[:.]/g,'-')+'-'+crypto.randomBytes(4).toString('hex');
  backup=file(path.join(BACKUP_FOLDER,id));fs.mkdirSync(backup,{recursive:true});
  for(const r of records)if(r.originalExists)copy(file(r.path),file(r.path,backup));
  manifest={name:id,patch:'ATOMOS_OWNER_SETTINGS_3TABS_V1',createdAt:new Date().toISOString(),status:'backed_up',files:records};
  const save=()=>fs.writeFileSync(path.join(backup,'manifest.json'),JSON.stringify(manifest,null,2));save();
  for(const r of records){const still=fs.existsSync(file(r.path))?sha(file(r.path)):null;if(still!==r.beforeSha256)throw Error('Source changed during stage: '+r.path)}
  console.log('[2/4] Backed up all affected source files: '+id);
  mutated=true;
  for(const r of records)if(r.beforeSha256!==r.afterSha256)copy(file(r.path,stage),file(r.path));
  validate(root);
  console.log('[3/4] Building production frontend to isolated temporary output...');
  temporaryViteBuild();
  manifest.status='success';manifest.completedAt=new Date().toISOString();save();
  console.log('ATOMOS_OWNER_SETTINGS_3TABS_BUILD_PASS');
  console.log('BACKUP '+id);
  console.log('Rollback command: .\\ROLLBACK-OWNER-SETTINGS-3TABS.ps1 -BackupName '+id);
 }catch(error){
  if(mutated&&manifest){
    const failed=[];
    for(const r of manifest.files){
      try{
        if(r.originalExists)copy(file(r.path,backup),file(r.path));
        else if(fs.existsSync(file(r.path)))fs.unlinkSync(file(r.path));
        const restored=fs.existsSync(file(r.path))?sha(file(r.path)):null;
        if(restored!==r.beforeSha256)throw Error('SHA256 mismatch');
      }catch(e){failed.push(r.path+': '+e.message)}
    }
    manifest.status=failed.length?'rollback_incomplete':'automatically_rolled_back';
    manifest.failure=error.message;
    fs.writeFileSync(path.join(backup,'manifest.json'),JSON.stringify(manifest,null,2));
    if(failed.length)throw Error('Auto rollback incomplete ('+failed.join(' | ')+'). Initial error: '+error.message);
    console.error('Automatic rollback PASS: original project source restored.');
  }
  throw error;
 }finally{fs.rmSync(stage,{recursive:true,force:true})}
}
function rollback(){
 const base=file(BACKUP_FOLDER);
 if(!fs.existsSync(base))throw Error('No Owner Settings rollback snapshots exist.');
 const ids=fs.readdirSync(base).sort().reverse();
 const provided=process.argv[3];
 if(provided && !/^\d{4}-\d{2}-\d{2}T[0-9A-Za-z-]+$/.test(provided))throw Error('Invalid backup name');
 const id=provided || ids.find(id=>{try{return JSON.parse(fs.readFileSync(path.join(base,id,'manifest.json'),'utf8')).status==='success'}catch{return false}});
 if(!id)throw Error('No successful Owner Settings backup found.');
 const folder=path.join(base,id),manifestPath=path.join(folder,'manifest.json');
 if(!fs.existsSync(manifestPath))throw Error('Backup manifest not found');
 const m=JSON.parse(fs.readFileSync(manifestPath,'utf8'));
 if(m.patch!=='ATOMOS_OWNER_SETTINGS_3TABS_V1')throw Error('Backup version mismatch.');
 const force=process.argv.includes('--force');
 for(const r of m.files){
  const current=fs.existsSync(file(r.path))?sha(file(r.path)):null;
  if(r.originalExists&&(!fs.existsSync(path.join(folder,r.path))||sha(path.join(folder,r.path))!==r.beforeSha256))throw Error('Corrupt backup: '+r.path);
  if(!force&&current!==r.afterSha256&&current!==r.beforeSha256)throw Error('Newer local changes in '+r.path+'; aborting safe rollback. Back them up separately before using -Force.');
 }
 for(const r of m.files){
  if(r.originalExists)copy(path.join(folder,r.path),file(r.path));
  else if(fs.existsSync(file(r.path)))fs.unlinkSync(file(r.path));
  const current=fs.existsSync(file(r.path))?sha(file(r.path)):null;
  if(current!==r.beforeSha256)throw Error('Rollback hash mismatch: '+r.path);
 }
 m.status='manually_rolled_back';m.rolledBackAt=new Date().toISOString();
 fs.writeFileSync(manifestPath,JSON.stringify(m,null,2));
 console.log('ATOMOS_OWNER_SETTINGS_ROLLBACK_PASS '+id);
}
try{if(process.argv[2]==='rollback')rollback();else apply()}catch(e){console.error('ATOMOS_OWNER_SETTINGS_PATCH_FAILED: '+e.message);process.exitCode=1}
