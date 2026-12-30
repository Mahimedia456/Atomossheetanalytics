"use strict";
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=__dirname,base=path.join(root,'SATISFACTION-AGENT-BACKUPS'),requested=process.argv[2];
const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
try{
 const dirs=fs.existsSync(base)?fs.readdirSync(base).sort().reverse():[];
 let chosen,manifest;
 for(const dir of requested?[requested]:dirs){if(!/^[0-9a-zA-Z-]+$/.test(dir))continue;const m=path.join(base,dir,'manifest.json');if(!fs.existsSync(m))continue;const data=JSON.parse(fs.readFileSync(m,'utf8'));if(data.version===1&&data.status==='success'){chosen=dir;manifest=data;break;}}
 if(!chosen)throw Error('No successful patch snapshot found.');
 const folder=path.join(base,chosen);
 for(const file of manifest.files){const target=path.join(root,file.path);if(file.existed&&sha(path.join(folder,'original',file.path))!==file.before)throw Error('Backup changed: '+file.path);if(fs.existsSync(target)&&sha(target)!==file.before&&sha(target)!==file.after)throw Error('Newer local changes found: '+file.path+'. No rollback performed.');}
 for(const file of manifest.files){const target=path.join(root,file.path);if(file.existed){fs.mkdirSync(path.dirname(target),{recursive:true});fs.copyFileSync(path.join(folder,'original',file.path),target);if(sha(target)!==file.before)throw Error('Restore verification failed: '+file.path);}else if(fs.existsSync(target))fs.rmSync(target);}
 manifest.status='rolled_back';manifest.rolledBackAt=new Date().toISOString();fs.writeFileSync(path.join(folder,'manifest.json'),JSON.stringify(manifest,null,2));console.log('ATOMOS_SATISFACTION_AGENT_ROLLBACK_PASS');
}catch(e){console.error(e.message);process.exitCode=1;}
