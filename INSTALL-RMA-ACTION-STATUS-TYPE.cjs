const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const crypto=require('node:crypto');
const cp=require('node:child_process');
const root=__dirname;
const names=[
 'backend/src/services/globalRmaSheetService.js',
 'frontend/src/pages/reports/rma/GlobalRmaPage.jsx',
 'frontend/src/pages/reports/rma/GlobalRmaFilters.jsx',
];
const marker='ATOMOS_RMA_ACTION_STATUS_TYPE_20261222';
const backupRoot=path.join(root,'.atomos-rma-action-backups');
const stamp=new Date().toISOString().replace(/[T:.Z]/g,'-').slice(0,19);
const id=stamp+'-'+crypto.randomBytes(4).toString('hex');
const backup=path.join(backupRoot,id);
const stage=fs.mkdtempSync(path.join(os.tmpdir(),'atomos-rma-action-stage-'));
const out=path.join(os.tmpdir(),'atomos-rma-action-build-'+crypto.randomBytes(4).toString('hex'));
let committed=false,manifest=null;
const sha=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const save=()=>fs.writeFileSync(path.join(backup,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
function checkExec(command,args,options={}) {
  const r=cp.spawnSync(command,args,{stdio:'inherit',cwd:root,...options});
  if(r.error)throw r.error;
  if(r.status!==0)throw Error(`${command} failed (exit code ${r.status ?? 'unknown'})`);
}
function copy(src,dst){fs.mkdirSync(path.dirname(dst),{recursive:true});fs.copyFileSync(src,dst)}
try {
 console.log('ATOMOS GLOBAL RMA | Exact Action / RMA Status / RMA Type');
 for(const rel of names){if(!fs.statSync(path.join(root,rel)).isFile())throw Error(`Missing source ${rel}`)}
 if(!fs.existsSync(path.join(root,'frontend/node_modules/vite')))throw Error('frontend/node_modules/vite missing; install frontend dependencies before applying.');
 fs.mkdirSync(backup,{recursive:true});
 manifest={patch:marker,id,createdAt:new Date().toISOString(),status:'backup_created',files:[]};
 for(const rel of names){const src=path.join(root,rel);copy(src,path.join(backup,rel));copy(src,path.join(stage,rel));manifest.files.push({path:rel,beforeSha256:sha(src),afterSha256:null,changed:false})}
 save();
 console.log('Backup:',backup);
 console.log('[1/3] Validating source patch on isolated copies...');
 checkExec(process.execPath,[path.join(root,'PATCH-RMA-ACTION-STATUS-TYPE.cjs'),stage]);
 checkExec(process.execPath,['--check',path.join(stage,names[0])]);
 checkExec(process.execPath,[path.join(root,'VERIFY-RMA-SOURCE-VALUES.cjs'),stage]);
 let count=0;
 for(const file of manifest.files){file.afterSha256=sha(path.join(stage,file.path));file.changed=file.afterSha256!==file.beforeSha256;if(file.changed)count++}
 if(!count){manifest.status='already_applied';save();console.log('ALREADY_APPLIED: no working source modified');}
 else {
 for(const file of manifest.files){if(sha(path.join(root,file.path))!==file.beforeSha256)throw Error(`Concurrent source modification detected: ${file.path}`)}
 console.log('[2/3] Committing validated source files...');
 committed=true;
 for(const file of manifest.files){if(file.changed)copy(path.join(stage,file.path),path.join(root,file.path))}
 manifest.status='verifying';save();
 console.log('[3/3] Backend test and isolated frontend Vite build...');
 checkExec(process.execPath,['--check',path.join(root,names[0])]);
 checkExec(process.execPath,[path.join(root,'VERIFY-RMA-SOURCE-VALUES.cjs'),root]);
 checkExec(process.platform==='win32'?'npm.cmd':'npm',['run','build','--','--outDir',out,'--emptyOutDir'],{
    cwd:path.join(root,'frontend'),shell:process.platform==='win32'});
 manifest.status='success';manifest.completedAt=new Date().toISOString();save();
 console.log('RMA_ACTION_STATUS_TYPE_APPLY_PASS');
 console.log('Rollback backup ID:',id);
 console.log('Existing frontend/dist untouched. Production not deployed.');
 }
} catch(err) {
 const problems=[];
 if(committed&&manifest){
  console.error('Verification failed; restoring original files...');
  for(const file of manifest.files){try{copy(path.join(backup,file.path),path.join(root,file.path));if(sha(path.join(root,file.path))!==file.beforeSha256)throw Error('SHA mismatch')}catch(e){problems.push(`${file.path}: ${e.message}`)}}
 }
 if(manifest){manifest.status=problems.length?'rollback_incomplete':committed?'automatically_rolled_back':'preflight_failed_original_unchanged';manifest.failure=err.message;save()}
 console.error('APPLY_FAILED:',err.message);
 if(problems.length)console.error('RESTORE_ERRORS:',problems.join('; '),'BACKUP:',backup);
 process.exitCode=1;
} finally {
 fs.rmSync(stage,{recursive:true,force:true});
 fs.rmSync(out,{recursive:true,force:true});
}
