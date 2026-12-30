"use strict";
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const root=__dirname,base=path.join(root,"SATISFACTION-NOTE-BACKUPS"),requested=process.argv[2];
const hash=(p)=>crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");
try{
  const dirs=fs.existsSync(base)?fs.readdirSync(base).sort().reverse():[];
  const choices=requested?[requested]:dirs;
  let backup,manifest;
  for(const d of choices){if(!/^[0-9a-zA-Z-]+$/.test(d))continue;const p=path.join(base,d,"manifest.json");if(!fs.existsSync(p))continue;const m=JSON.parse(fs.readFileSync(p));if(requested||m.status==="success"){backup=path.join(base,d);manifest=m;break;}}
  if(!backup)throw new Error("No successful satisfaction-note backup found.");
  if(manifest.version!==1||!["success","already_applied"].includes(manifest.status))throw new Error("Selected snapshot is not a successful patch.");
  for(const item of manifest.entries){const target=path.join(root,item.path);if(item.exists && hash(path.join(backup,"original",item.path))!==item.beforeSha256)throw new Error("Backup tampered: "+item.path);if(fs.existsSync(target) && hash(target)!==item.beforeSha256 && hash(target)!==item.afterSha256)throw new Error("Newer local edits exist in "+item.path+". No files restored.");}
  for(const item of manifest.entries){const target=path.join(root,item.path);if(item.exists){fs.mkdirSync(path.dirname(target),{recursive:true});fs.copyFileSync(path.join(backup,"original",item.path),target);if(hash(target)!==item.beforeSha256)throw new Error("Restore failed: "+item.path)}else if(fs.existsSync(target))fs.rmSync(target)}
  manifest.status="manually_rolled_back";manifest.rolledBackAt=new Date().toISOString();fs.writeFileSync(path.join(backup,"manifest.json"),JSON.stringify(manifest,null,2));console.log("ATOMOS_SATISFACTION_INTERNAL_NOTE_ROLLBACK_PASS");
}catch(error){console.error(error.message);process.exitCode=1;}
