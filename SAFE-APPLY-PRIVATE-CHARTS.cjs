#!/usr/bin/env node
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const cp=require('node:child_process');
const crypto=require('node:crypto');
const root=process.cwd();
const payload=__dirname;
const patchScript=path.join(payload,'PATCH-PRIVATE-CHARTS.cjs');
const originals=[
 'backend/src/index.js',
 'frontend/src/main.jsx',
 'frontend/src/App.jsx',
 'frontend/src/layouts/AppLayout.jsx',
 'frontend/src/components/ChartCard.jsx'
];
const additions=[
 'backend/src/services/chartSettingsService.js',
 'backend/src/routes/chartSettingsRoutes.js',
 'frontend/src/services/chartSettingsCatalog.js',
 'frontend/src/services/chartSettingsApi.js',
 'frontend/src/context/ChartSettingsContext.jsx',
 'frontend/src/components/SelectedChart.jsx',
 'frontend/src/pages/private/ChartSettingsPage.jsx'
];
const touched=[...originals,...additions];
const sha=s=>crypto.createHash('sha256').update(fs.readFileSync(s)).digest('hex');
function command(file, args, cwd) {
  // Windows: process.execPath can be `C:\Program Files\nodejs\node.exe`.
  // A shell splits this path unless carefully escaped. Run .exe files directly.
  // npm.cmd is a Windows command script and must use cmd.exe.
  const needsShell = process.platform === 'win32' && /\.(?:cmd|bat)$/i.test(path.basename(file));
  const result = cp.spawnSync(file, args, {
    cwd,
    stdio: 'inherit',
    shell: needsShell,
    windowsHide: true,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw Error(`${file} failed with exit code ${result.status}`);
  }
}
function jsonWrite(f,value){fs.writeFileSync(f,JSON.stringify(value,null,2),'utf8')}
function safeCopy(src,dst){fs.mkdirSync(path.dirname(dst),{recursive:true});fs.copyFileSync(src,dst)}
function prepareStage(){
 const stage=fs.mkdtempSync(path.join(os.tmpdir(),'atomos-chart-settings-'));
 for(const rel of originals){const source=path.join(root,rel);if(!fs.existsSync(source))throw Error('Missing required source '+rel);safeCopy(source,path.join(stage,rel))}
 for(const rel of additions){const source=path.join(root,rel);if(fs.existsSync(source))safeCopy(source,path.join(stage,rel))}
 command(process.execPath,[patchScript],stage);
 let ts=null;
 try{ts=require(path.join(root,'frontend/node_modules/typescript'));}catch(_){try{ts=require('typescript')}catch(_){}}
 if(ts){
  for(const rel of touched.filter(x=>/\.jsx$/.test(x))){const file=path.join(stage,rel);const source=fs.readFileSync(file,'utf8');const output=ts.transpileModule(source,{fileName:rel,reportDiagnostics:true,compilerOptions:{jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022,allowJs:true}});const parseErrors=(output.diagnostics||[]).filter(x=>x.category===ts.DiagnosticCategory.Error);if(parseErrors.length)throw Error('JSX parser failed '+rel+': '+parseErrors.map(x=>ts.flattenDiagnosticMessageText(x.messageText,' ')).join('; '))}
 }
 for(const rel of touched.filter(x=>/\.js$/.test(x))){command(process.execPath,['--check',path.join(stage,rel)],stage)}
 return stage;
}
function apply(){
 const stage=prepareStage();
 const stamp=new Date().toISOString().replace(/[:.]/g,'-');
 const directory=path.join(root,'ATOMOS-CHART-ROLLBACK',stamp);
 fs.mkdirSync(directory,{recursive:true});
 const manifest={patch:'ATOMOS_PRIVATE_CHART_CONTROL_V1',createdAt:new Date().toISOString(),status:'backed_up',files:[]};
 try{
  for(const rel of touched){const current=path.join(root,rel);const staged=path.join(stage,rel);const exists=fs.existsSync(current);const originalHash=exists?sha(current):null;
   // Never silently overwrite a separately existing new feature file.
   if(additions.includes(rel)&&exists&&sha(current)!==sha(staged))throw Error('Existing customized chart feature file detected: '+rel+'. Refusing unsafe overwrite.');
   if(exists)safeCopy(current,path.join(directory,rel));
   manifest.files.push({path:rel,existed:exists,beforeSha256:originalHash,afterSha256:sha(staged)});
  }
  jsonWrite(path.join(directory,'manifest.json'),manifest);
  for(const e of manifest.files){const current=path.join(root,e.path);if(e.existed&&sha(current)!==e.beforeSha256)throw Error('Source changed during backup: '+e.path)}
  for(const e of manifest.files){safeCopy(path.join(stage,e.path),path.join(root,e.path))}
  manifest.status='verifying';jsonWrite(path.join(directory,'manifest.json'),manifest);
  command(process.execPath,['--check',path.join(root,'backend/src/index.js')],root);
  command(process.execPath,['--check',path.join(root,'backend/src/services/chartSettingsService.js')],root);
  command(process.execPath,['--check',path.join(root,'backend/src/routes/chartSettingsRoutes.js')],root);
  // Validates frontend source without publishing to frontend/dist; Vite output goes to a temporary directory.
  if(fs.existsSync(path.join(root,'frontend/node_modules/vite'))){
   const out=fs.mkdtempSync(path.join(os.tmpdir(),'atomos-chart-build-'));
   try{command(process.platform==='win32'?'npm.cmd':'npm',['run','build','--','--outDir',out,'--emptyOutDir'],path.join(root,'frontend'))}
   finally{fs.rmSync(out,{recursive:true,force:true})}
  }else{console.log('WARNING: frontend node_modules/vite missing; source syntax checked, Vite build not run. Install dependencies then run npm run build.');}
  manifest.status='success';jsonWrite(path.join(directory,'manifest.json'),manifest);
  console.log('ATOMOS_PRIVATE_CHART_SETTINGS_APPLY_PASS');console.log('Rollback snapshot: '+stamp);
 }catch(err){
  console.error('Validation failed, restoring previous source:',err.message);
  let errors=[];
  for(const e of [...manifest.files].reverse()){
   try{const f=path.join(root,e.path);if(e.existed)safeCopy(path.join(directory,e.path),f);else fs.rmSync(f,{force:true});if(e.existed&&sha(f)!==e.beforeSha256)throw Error('Hash mismatch')}
   catch(e2){errors.push(e.path+':'+e2.message)}
  }
  manifest.status=errors.length?'rollback_incomplete':'automatically_rolled_back';jsonWrite(path.join(directory,'manifest.json'),manifest);
  if(errors.length)throw Error('Automatic rollback incomplete: '+errors.join('; '));
  throw err;
 }finally{fs.rmSync(stage,{recursive:true,force:true})}
}
function rollback(){
 const base=path.join(root,'ATOMOS-CHART-ROLLBACK');if(!fs.existsSync(base))throw Error('No rollback backups found.');
 const entries=fs.readdirSync(base).sort().reverse();
 const chosen=process.argv[3]||entries.find(x=>{try{return JSON.parse(fs.readFileSync(path.join(base,x,'manifest.json'),'utf8')).status==='success'}catch{return false}});
 if(!chosen)throw Error('No successful patch snapshot found.');
 const dir=path.join(base,chosen);const m=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json'),'utf8'));
 if(m.patch!=='ATOMOS_PRIVATE_CHART_CONTROL_V1')throw Error('Wrong rollback snapshot type.');
 for(const e of m.files){const f=path.join(root,e.path);if(e.existed&&sha(path.join(dir,e.path))!==e.beforeSha256)throw Error('Backup corrupted: '+e.path);
  if(fs.existsSync(f)){const hash=sha(f);if(hash!==e.afterSha256&&hash!==e.beforeSha256)throw Error('Newer edits detected: '+e.path+'; refusing overwrite. Make a copy of newer edits first.')}}
 for(const e of m.files){const f=path.join(root,e.path);if(e.existed)safeCopy(path.join(dir,e.path),f);else fs.rmSync(f,{force:true})}
 m.status='manually_rolled_back';jsonWrite(path.join(dir,'manifest.json'),m);console.log('ATOMOS_PRIVATE_CHART_SETTINGS_ROLLBACK_PASS',chosen);
}
try{if(process.argv[2]==='rollback')rollback();else apply()}catch(e){console.error(e.message);process.exitCode=1}
