#!/usr/bin/env node
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const cp=require('node:child_process');
const crypto=require('node:crypto');
const root=process.cwd();
const patchRoot=__dirname;
const changed=[
 'frontend/src/components/SelectedChart.jsx',
 'frontend/src/components/ChartCard.jsx',
 'frontend/src/pages/reports/rma/GlobalRmaPage.jsx',
];
const context=[
 'frontend/src/context/ChartSettingsContext.jsx',
 'frontend/src/services/chartSettingsCatalog.js',
 'frontend/src/pages/private/ChartSettingsPage.jsx',
 'frontend/src/main.jsx',
 'frontend/src/App.jsx',
 'backend/src/routes/chartSettingsRoutes.js',
 'backend/src/index.js',
];
const all=[...changed,...context];
const SNAPSHOT='ATOMOS-CHART-WIRING-V2-BACKUPS';
function sha(f){return crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex')}
function copy(from,to){fs.mkdirSync(path.dirname(to),{recursive:true});fs.copyFileSync(from,to)}
function file(rel,base=root){return path.join(base,rel)}
function run(program,args,cwd){
 const result=cp.spawnSync(program,args,{cwd,stdio:'inherit',shell:false,windowsHide:true,encoding:'utf8'});
 if(result.error)throw result.error;
 if(result.status!==0)throw Error(path.basename(program)+' failed, exit '+result.status);
}
function verify(base){run(process.execPath,[file('VERIFY-CHART-WIRING-V2.cjs',patchRoot)],base)}
function parseJsx(base){
 let ts;
 try{ts=require(path.join(root,'frontend/node_modules/typescript'))}catch(e){try{ts=require('typescript')}catch(e2){}}
 if(ts){
  for(const rel of changed){const source=fs.readFileSync(file(rel,base),'utf8');const result=ts.transpileModule(source,{fileName:rel,reportDiagnostics:true,compilerOptions:{jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}});const errors=(result.diagnostics||[]).filter(d=>d.category===ts.DiagnosticCategory.Error);if(errors.length)throw Error('JSX syntax invalid in '+rel+': '+errors.map(d=>ts.flattenDiagnosticMessageText(d.messageText,' ')).join('; '));}
  console.log('CHART_WIRING_V2_JSX_PARSE_PASS');
 }else{
  console.log('NOTE: TypeScript parser unavailable; complete Vite build required next.');
 }
}
function buildInTemp(){
 const viteDir=file('frontend/node_modules/vite');
 if(!fs.existsSync(viteDir))throw Error('frontend/node_modules/vite missing. Run npm install in frontend first; no existing dist touched.');
 const npmCli=path.join(path.dirname(process.execPath),'node_modules','npm','bin','npm-cli.js');
 if(!fs.existsSync(npmCli))throw Error('Cannot locate npm-cli.js beside Node. Run npm run build manually; no commit will be marked successful.');
 const target=fs.mkdtempSync(path.join(os.tmpdir(),'atomos-chart-v2-dist-'));
 try{run(process.execPath,[npmCli,'run','build','--','--outDir',target,'--emptyOutDir'],file('frontend'))}
 finally{fs.rmSync(target,{recursive:true,force:true})}
}
function apply(){
 for(const rel of all){if(!fs.existsSync(file(rel)))throw Error('Required project file missing: '+rel)}
 const stage=fs.mkdtempSync(path.join(os.tmpdir(),'atomos-chart-v2-stage-'));
 let backupPath,manifest=null,modified=false;
 try{
  for(const rel of all)copy(file(rel),file(rel,stage));
  console.log('[1/4] Stage patch safely without editing current project...');
  run(process.execPath,[file('PATCH-CHART-WIRING-V2.cjs',patchRoot)],stage);
  verify(stage);
  parseJsx(stage);
  const records=changed.map(rel=>({path:rel,beforeSha256:sha(file(rel)),afterSha256:sha(file(rel,stage))}));
  if(records.every(r=>r.beforeSha256===r.afterSha256)){console.log('ATOMOS_CHART_WIRING_V2_ALREADY_APPLIED');return;}
  console.log('[2/4] Save immutable SHA256 originals...');
  const name=new Date().toISOString().replace(/[:.]/g,'-')+'-'+crypto.randomBytes(3).toString('hex');
  backupPath=file(path.join(SNAPSHOT,name));
  fs.mkdirSync(backupPath,{recursive:true});
  for(const rel of changed)copy(file(rel),file(rel,backupPath));
  manifest={patch:'ATOMOS_CHART_WIRING_V2',name,createdAt:new Date().toISOString(),status:'backed_up',files:records};
  fs.writeFileSync(path.join(backupPath,'manifest.json'),JSON.stringify(manifest,null,2));
  for(const r of records)if(sha(file(r.path))!==r.beforeSha256)throw Error('Source changed during staging: '+r.path);
  console.log('[3/4] Apply 3 targeted frontend changes...');
  modified=true;
  for(const rel of changed)copy(file(rel,stage),file(rel));
  verify(root);
  console.log('[4/4] Production Vite build into isolated temp output (dist untouched)...');
  buildInTemp();
  manifest.status='success';manifest.completedAt=new Date().toISOString();
  fs.writeFileSync(path.join(backupPath,'manifest.json'),JSON.stringify(manifest,null,2));
  console.log('ATOMOS_CHART_SETTINGS_WIRING_V2_BUILD_PASS');
  console.log('BACKUP '+name);
  console.log('Rollback: .\\ROLLBACK-CHART-WIRING-V2.ps1 -BackupName '+name);
 }catch(error){
  if(modified&&manifest){
   const failures=[];
   for(const r of manifest.files){try{copy(file(r.path,backupPath),file(r.path));if(sha(file(r.path))!==r.beforeSha256)throw Error('SHA mismatch')}catch(e){failures.push(r.path+': '+e.message)}}
   manifest.status=failures.length?'rollback_incomplete':'automatically_rolled_back';manifest.error=error.message;
   fs.writeFileSync(path.join(backupPath,'manifest.json'),JSON.stringify(manifest,null,2));
   if(failures.length)throw Error('Automatic rollback INCOMPLETE: '+failures.join(' | ')+'; original failure: '+error.message);
   console.error('Original source restored after failure.');
  }
  throw error;
 }finally{fs.rmSync(stage,{recursive:true,force:true})}
}
function rollback(){
 const base=file(SNAPSHOT);
 if(!fs.existsSync(base))throw Error('No chart V2 backups exist.');
 const ids=fs.readdirSync(base).sort().reverse();
 const input=process.argv[3];
 if(input && !/^[0-9]{4}-[0-9A-Za-zT-Z-]+$/.test(input))throw Error('Invalid backup ID.');
 let selected=input;
 if(!selected)selected=ids.find(id=>{try{return JSON.parse(fs.readFileSync(path.join(base,id,'manifest.json'))).status==='success'}catch{return false}});
 if(!selected)throw Error('No successful chart V2 backup found.');
 const backup=file(path.join(SNAPSHOT,selected));
 const m=JSON.parse(fs.readFileSync(path.join(backup,'manifest.json'),'utf8'));
 if(m.patch!=='ATOMOS_CHART_WIRING_V2')throw Error('Wrong snapshot version; no files modified.');
 const force=process.argv.includes('--force');
 for(const r of m.files){const original=file(r.path,backup),current=file(r.path);
  if(!fs.existsSync(original)||sha(original)!==r.beforeSha256)throw Error('Corrupt backup source: '+r.path);
  if(fs.existsSync(current)&&!force){const h=sha(current);if(h!==r.afterSha256&&h!==r.beforeSha256)throw Error('Newer edits detected in '+r.path+'. Refusing overwrite; save them first or use -Force intentionally.');}
 }
 for(const r of m.files){copy(file(r.path,backup),file(r.path));if(sha(file(r.path))!==r.beforeSha256)throw Error('Rollback source hash mismatch: '+r.path)}
 m.status='manually_rolled_back';m.rollbackAt=new Date().toISOString();
 fs.writeFileSync(path.join(backup,'manifest.json'),JSON.stringify(m,null,2));
 console.log('ATOMOS_CHART_WIRING_V2_ROLLBACK_PASS '+selected);
}
try{if(process.argv[2]==='rollback')rollback();else apply()}catch(error){console.error('ATOMOS_CHART_WIRING_V2_FAILED: '+error.message);process.exitCode=1}
