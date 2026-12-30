"use strict";
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto'),{spawnSync}=require('node:child_process');
const root=__dirname,backupRoot=path.join(root,'SATISFACTION-AGENT-BACKUPS');
const paths=[
'backend/src/services/satisfactionInternalNoteWriteService.js',
'backend/src/services/satisfactionAgentWriteService.js',
'backend/src/services/satisfactionSheetService.js',
'backend/src/controllers/satisfactionController.js',
'backend/src/routes/satisfactionRoutes.js',
'backend/src/services/moduleControlsService.js',
'frontend/src/services/moduleControlsApi.js',
'frontend/src/pages/private/ModuleControlsPage.jsx',
'frontend/src/services/chartSettingsCatalog.js',
'frontend/src/services/satisfactionApi.js',
'frontend/src/pages/reports/satisfaction/SatisfactionAgentEditor.jsx',
'frontend/src/pages/reports/satisfaction/SatisfactionPage.jsx',
'frontend/src/pages/reports/satisfaction/SatisfactionReportTable.jsx',
'frontend/src/components/ChartCard.jsx',
'frontend/src/components/SelectedChart.jsx',
];
const allowedNew=new Set(['backend/src/services/satisfactionAgentWriteService.js','frontend/src/pages/reports/satisfaction/SatisfactionAgentEditor.jsx']);
const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const stamp=()=>new Date().toISOString().replace(/[-:T.Z]/g,'').slice(0,14)+'-'+crypto.randomBytes(4).toString('hex');
const backup=path.join(backupRoot,stamp()), manifestPath=path.join(backup,'manifest.json');
const stage=fs.mkdtempSync(path.join(os.tmpdir(),'atomos-satisfaction-agent-'));
const buildRel='../.atomos-sat-agent-check-'+crypto.randomBytes(6).toString('hex');
const buildPath=path.resolve(root,'frontend',buildRel);
let manifest={version:1,createdAt:new Date().toISOString(),status:'starting',files:[]};
let applied=false;
function persist(){fs.mkdirSync(backup,{recursive:true});fs.writeFileSync(manifestPath,JSON.stringify(manifest,null,2));}
function run(bin,args,opts={}){const r=spawnSync(bin,args,{stdio:'inherit',shell:false,windowsHide:true,...opts});if(r.error)throw r.error;if(r.status!==0)throw Error(bin+' failed with exit code '+r.status);}
function restore(){const errs=[];for(const entry of manifest.files){const dst=path.join(root,entry.path);try{if(entry.existed){fs.mkdirSync(path.dirname(dst),{recursive:true});fs.copyFileSync(path.join(backup,'original',entry.path),dst);if(sha(dst)!==entry.before)throw Error('restore checksum mismatch');}else if(fs.existsSync(dst))fs.rmSync(dst);}catch(e){errs.push(entry.path+': '+e.message);}}return errs;}
try{
 console.log('ATOMOS SATISFACTION AGENT | SAFE APPLY + BUILD');
 for(const p of paths){const source=path.join(root,p);if(!allowedNew.has(p)&&!fs.existsSync(source))throw Error('Missing required current project file: '+p);}
 fs.mkdirSync(backup,{recursive:true});
 for(const p of paths){const src=path.join(root,p),dst=path.join(stage,p),original=path.join(backup,'original',p),existed=fs.existsSync(src);fs.mkdirSync(path.dirname(dst),{recursive:true});if(existed){fs.mkdirSync(path.dirname(original),{recursive:true});fs.copyFileSync(src,original);fs.copyFileSync(src,dst);}manifest.files.push({path:p,existed,before:existed?sha(src):null,after:null});}
 manifest.status='backed_up';persist();
 console.log('[1/4] Patch in isolated staging...');
 run(process.execPath,[path.join(root,'PATCH-SATISFACTION-AGENTS.cjs'),stage,path.join(root,'payload')]);
 for(const entry of manifest.files){const staged=path.join(stage,entry.path);if(!fs.existsSync(staged))throw Error('Patched file not generated: '+entry.path);entry.after=sha(staged);}
 const dirty=manifest.files.filter(x=>x.before!==x.after);
 if(!dirty.length){manifest.status='already_applied';persist();console.log('ATOMOS_SATISFACTION_AGENT_ALREADY_APPLIED');process.exit(0);}
 for(const entry of manifest.files){const dst=path.join(root,entry.path),exists=fs.existsSync(dst);if(exists!==entry.existed||(exists&&sha(dst)!==entry.before))throw Error('Source changed while staging: '+entry.path);}
 console.log(`[2/4] Apply ${dirty.length} file(s) with original backups...`);applied=true;
 for(const entry of dirty){const dst=path.join(root,entry.path);fs.mkdirSync(path.dirname(dst),{recursive:true});fs.copyFileSync(path.join(stage,entry.path),dst);}
 manifest.status='applied_verifying';persist();
 console.log('[3/4] Backend syntax + Vite production build...');
 for(const p of paths.filter(x=>x.startsWith('backend/')))run(process.execPath,['--check',path.join(root,p)]);
 if(process.env.ATOMOS_SAT_AGENT_SKIP_BUILD!=='1'){
  const cwd=path.join(root,'frontend');
  if(!fs.existsSync(path.join(cwd,'node_modules','vite')))throw Error('frontend/node_modules/vite missing. Run npm install in frontend first.');
  if(process.platform==='win32')run('cmd.exe',['/d','/s','/c',`npm run build -- --outDir ${buildRel} --emptyOutDir`],{cwd});
  else run('npm',['run','build','--','--outDir',buildRel,'--emptyOutDir'],{cwd});
 }
 manifest.status='success';manifest.completedAt=new Date().toISOString();persist();
 console.log('[4/4] Checked. frontend/dist and current environment variables untouched.');
 console.log('ATOMOS_SATISFACTION_AGENT_BUILD_PASS');
 console.log('Rollback snapshot: '+path.basename(backup));
}catch(e){manifest.error=e.message;const errs=applied?restore():[];manifest.status=errs.length?'rollback_incomplete':applied?'automatically_rolled_back':'preflight_failed';persist();console.error('PATCH FAILED: '+e.message);if(applied)console.error(errs.length?'Rollback errors: '+errs.join('; '):'Original files restored automatically.');process.exitCode=1;
}finally{try{fs.rmSync(stage,{recursive:true,force:true});}catch{}try{fs.rmSync(buildPath,{recursive:true,force:true});}catch{}}
