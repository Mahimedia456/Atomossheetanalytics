const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=__dirname, base=path.join(root,'.atomos-rma-action-backups'),marker='ATOMOS_RMA_ACTION_STATUS_TYPE_20261222';
const sha=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const copy=(a,b)=>{fs.mkdirSync(path.dirname(b),{recursive:true});fs.copyFileSync(a,b)};
const id=process.argv.find((a,i)=>i>1&&!a.startsWith('--'));
const force=process.argv.includes('--force');
try{
 if(id&&!/^[0-9]{4}-[0-9]{2}-[0-9]{2}-[0-9]{2}-[0-9]{2}-[0-9]{2}-[a-f0-9]{8}$/.test(id))throw Error('Invalid backup ID');
 const candidates=id?[id]:fs.readdirSync(base).sort().reverse();
 let selected=null,manifest=null;
 for(const name of candidates){const folder=path.join(base,name),m=path.join(folder,'manifest.json');if(!fs.existsSync(m))continue;const j=JSON.parse(fs.readFileSync(m));if(j.patch===marker&&j.status==='success'){selected=folder;manifest=j;break}}
 if(!selected)throw Error('No successful matching rollback snapshot found.');
 for(const file of manifest.files){const from=path.join(selected,file.path),to=path.join(root,file.path);if(!fs.existsSync(from)||sha(from)!==file.beforeSha256)throw Error(`Backup integrity check failed: ${file.path}`);if(!force){if(!fs.existsSync(to))throw Error(`Current source missing: ${file.path}`);const h=sha(to);if(h!==file.beforeSha256&&h!==file.afterSha256)throw Error(`Newer edits found: ${file.path}. Refusing overwrite; use --force after manual backup.`)}}
 for(const file of manifest.files){copy(path.join(selected,file.path),path.join(root,file.path));if(sha(path.join(root,file.path))!==file.beforeSha256)throw Error(`Rollback verification failed: ${file.path}`)}
 manifest.status='manually_rolled_back';manifest.rolledBackAt=new Date().toISOString();fs.writeFileSync(path.join(selected,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
 console.log('RMA_ACTION_STATUS_TYPE_ROLLBACK_PASS');
 console.log('Restored 3 original source files. Google Sheets and frontend/dist untouched.');
}catch(e){console.error('ROLLBACK_ABORTED:',e.message);process.exitCode=1}
