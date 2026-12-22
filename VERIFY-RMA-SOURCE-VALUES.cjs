const fs = require('node:fs');
const assert = require('node:assert/strict');
const path = require('node:path');
(async () => {
 const root = process.argv[2];
 const loc = path.join(root,'backend/src/services/globalRmaSheetService.js');
 let source=fs.readFileSync(loc,'utf8');
 source=source.replace(/import\s*\{[\s\S]*?\}\s*from\s*["']\.\/googleSheetService\.js["'];/,`const cleanText = (v) => String(v ?? '').trim(); const readSheetRows = async () => [];`)
 + '\nexport {normalizeGlobalRmaRow};' + (source.includes('function normalizeAdditionalGlobalRmaRow(') ? '\nexport {normalizeAdditionalGlobalRmaRow};' : '');
 const mod=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
 const usa=mod.normalizeGlobalRmaRow({'Entry Date':'18-August-2025','Ticket':'219780','Device Name':'Ninja','Product with fault':'ATOMNJA004','Action':'Replacement','RMA Status':'Completed','RMA Type':'Regular','Quantity':'1','Fault Category':'Mainboard'},'USA',2);
 const emea=mod.normalizeGlobalRmaRow({'Entry Date':'20-Jun-2025','Ticket':'206343','Device Name':'Ninja V','Action':'Recieving Only','RMA Status':'Pending due to Rush','RMA Type':'DTC','Quantity':'1','Fault Category':'Other'},'EMEA',2);
 const hk=mod.normalizeAdditionalGlobalRmaRow ? mod.normalizeAdditionalGlobalRmaRow({'Entry Date':'18-May-26','Ticket':'228803','Device Name':'Ninja V Plus','Status':'Completed','Warranty Status':'Out of warranty','Fault Category':'Faulty Fan'},'HK',3,'HK') : null;
 for(const [r,act,status,t] of [[usa,'Replacement','Completed','Regular'],[emea,'Recieving Only','Pending due to Rush','DTC'],...(hk ? [[hk,'','','']] : [])]){
  assert.equal(r.actionTaken,act);assert.equal(r.rmaStatus,status);assert.equal(r.rmaType,t);
 }
 const rows=[usa,emea,...(hk ? [hk] : [])], analytic=mod.buildGlobalRmaAnalytics(rows),filters=mod.buildGlobalRmaFilterOptions(rows);
 assert.deepEqual(analytic.byRmaStatus.map(x=>x.name),['Completed','Pending due to Rush']);
 assert.deepEqual(analytic.byActionTaken.map(x=>x.name),['Recieving Only','Replacement']);
 assert.deepEqual(analytic.byRmaType.map(x=>x.name),['DTC','Regular']);
 assert.deepEqual(filters.rmaStatuses,['Completed','Pending due to Rush']);
 assert.deepEqual(filters.actionsTaken,['Recieving Only','Replacement']);
 assert.deepEqual(filters.rmaTypes,['DTC','Regular']);
 assert.equal(mod.filterGlobalRmaRows(rows,{rmaType:'DTC'}).length,1);
 assert.equal(mod.filterGlobalRmaRows(rows,{rmaStatus:'Pending due to Rush'}).length,1);
 assert.equal(mod.filterGlobalRmaRows(rows,{actionTaken:'Replacement'}).length,1);
 console.log('RMA_SOURCE_VALUES_TEST_PASS');
})().catch(e=>{console.error(e);process.exit(1)});
