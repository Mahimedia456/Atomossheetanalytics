"use strict";
const fs=require("node:fs");
const path=require("node:path");
const os=require("node:os");
const crypto=require("node:crypto");
const {spawnSync}=require("node:child_process");
const root=__dirname;
const fileNames=[
"backend/src/services/satisfactionSheetService.js",
"backend/src/controllers/satisfactionController.js",
"backend/src/routes/satisfactionRoutes.js",
"backend/src/services/satisfactionInternalNoteWriteService.js",
"frontend/src/pages/reports/satisfaction/SatisfactionReportTable.jsx",
"frontend/src/pages/reports/satisfaction/SatisfactionInternalNoteEditor.jsx",
"frontend/src/pages/reports/satisfaction/SatisfactionPage.jsx",
"frontend/src/services/satisfactionApi.js",
];
const existingOnly=fileNames.filter(f=>!f.endsWith("satisfactionInternalNoteWriteService.js") && !f.endsWith("SatisfactionInternalNoteEditor.jsx"));
const backupBase=path.join(root,"SATISFACTION-NOTE-BACKUPS");
const hash=(name)=>crypto.createHash("sha256").update(fs.readFileSync(name)).digest("hex");
function run(binary,args,opts={}){const r=spawnSync(binary,args,{stdio:"inherit",shell:false,windowsHide:true,...opts});if(r.error)throw r.error;if(r.status!==0)throw new Error(`${binary} failed with exit code ${r.status}`);}
const stamp=()=>new Date().toISOString().replace(/[-:T.Z]/g,"").slice(0,14)+"-"+crypto.randomBytes(4).toString("hex");
const backup=path.join(backupBase,stamp());
const manifestPath=path.join(backup,"manifest.json");
const stage=fs.mkdtempSync(path.join(os.tmpdir(),"atomos-satisfaction-note-"));
// Vite 8 on Windows treats quoted absolute --outDir paths as literal file names.
// Use a safe relative path without spaces or shell quotes; do not touch frontend/dist.
const buildRel=`../.atomos-satisfaction-note-verify-${crypto.randomBytes(6).toString("hex")}`;
const buildOutput=path.resolve(root,"frontend",buildRel);
let manifest={version:1,createdAt:new Date().toISOString(),status:"preparing",entries:[],failure:null};
let changed=false;
function persist(){fs.mkdirSync(backup,{recursive:true});fs.writeFileSync(manifestPath,JSON.stringify(manifest,null,2));}
function restore(){
  let errors=[];
  for(const entry of manifest.entries){
    const target=path.join(root,entry.path);
    try {
      if(entry.exists){fs.mkdirSync(path.dirname(target),{recursive:true});fs.copyFileSync(path.join(backup,"original",entry.path),target);if(hash(target)!==entry.beforeSha256)throw new Error("hash mismatch");}
      else if(fs.existsSync(target))fs.rmSync(target);
    }catch(e){errors.push(`${entry.path}: ${e.message}`)}
  }
  return errors;
}
try {
  console.log("ATOMOS SATISFACTION INTERNAL NOTE | SAFE APPLY");
  for(const file of existingOnly){const p=path.join(root,file);if(!fs.existsSync(p))throw new Error(`Required project file not found: ${file}`);}
  fs.mkdirSync(backup,{recursive:true});
  for(const file of fileNames){const source=path.join(root,file),snapshot=path.join(backup,"original",file),staged=path.join(stage,file),exists=fs.existsSync(source);fs.mkdirSync(path.dirname(staged),{recursive:true});if(exists){fs.mkdirSync(path.dirname(snapshot),{recursive:true});fs.copyFileSync(source,snapshot);fs.copyFileSync(source,staged);}manifest.entries.push({path:file,exists,beforeSha256:exists?hash(source):null,afterSha256:null});}
  manifest.status="backed_up";persist();
  console.log("[1/4] Staging and validating source (real files unchanged)...");
  run(process.execPath,[path.join(root,"PATCH-SATISFACTION-INTERNAL-NOTE.cjs"),stage,path.join(root,"payload")]);
  for(const file of fileNames.filter(x=>x.startsWith("backend/")||x.endsWith("satisfactionApi.js")))run(process.execPath,["--check",path.join(stage,file)]);
  for(const entry of manifest.entries){entry.afterSha256=hash(path.join(stage,entry.path));}
  const dirty=manifest.entries.filter(e=>e.beforeSha256!==e.afterSha256);
  if(!dirty.length){manifest.status="already_applied";persist();console.log("SATISFACTION_INTERNAL_NOTE_ALREADY_APPLIED");process.exit(0)}
  console.log(`[2/4] Applying ${dirty.length} verified files...`);
  for(const entry of manifest.entries){const target=path.join(root,entry.path);const current=fs.existsSync(target);if(current!==entry.exists ||(current && hash(target)!==entry.beforeSha256))throw new Error(`File changed during patch staging: ${entry.path}`);}
  changed=true;
  for(const entry of dirty){const target=path.join(root,entry.path);fs.mkdirSync(path.dirname(target),{recursive:true});fs.copyFileSync(path.join(stage,entry.path),target);}
  manifest.status="applied_verifying";persist();
  console.log("[3/4] Checking backend syntax and frontend Vite production build...");
  for(const file of fileNames.filter(x=>x.startsWith("backend/")))run(process.execPath,["--check",path.join(root,file)]);
  if(process.env.ATOMOS_INTERNAL_TEST_SKIP_BUILD!=="1"){
    const cwd=path.join(root,"frontend");
    if(process.platform==="win32"){
      const command=`npm run build -- --outDir ${buildRel} --emptyOutDir`;
      run("cmd.exe",["/d","/s","/c",command],{cwd});
    }else run("npm",["run","build","--","--outDir",buildRel,"--emptyOutDir"],{cwd});
  }
  console.log("[4/4] All source changes verified. Existing frontend/dist untouched.");
  manifest.status="success";manifest.completedAt=new Date().toISOString();persist();
  console.log("ATOMOS_SATISFACTION_INTERNAL_NOTE_BUILD_PASS");
  console.log(`Rollback snapshot: ${path.basename(backup)}`);
  console.log("Note: Google Sheet writes additionally require backend service account Editor credentials.");
}catch(e){manifest.failure=e.message;const errors=changed?restore():[];manifest.status=errors.length?"rollback_incomplete":changed?"automatically_rolled_back":"preflight_failed";persist();console.error("PATCH FAILED: "+e.message);if(changed)console.error(errors.length?`ROLLBACK INCOMPLETE: ${errors.join("; ")}`:"Original source restored automatically.");process.exitCode=1;
}finally {try{fs.rmSync(stage,{force:true,recursive:true})}catch{};try{fs.rmSync(buildOutput,{force:true,recursive:true})}catch{}}
