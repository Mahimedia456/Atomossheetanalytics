/*
 * Atomos Global RMA APAC/HK additive integration patch.
 * Applies surgical, idempotent source edits instead of replacing an old report page.
 */
const fs = require('fs');
const path = require('path');
const root = process.cwd();
const backend = path.join(root, 'backend', 'src', 'services', 'globalRmaSheetService.js');
const controller = path.join(root, 'backend', 'src', 'controllers', 'globalRmaController.js');
const frontend = path.join(root, 'frontend', 'src', 'pages', 'reports', 'rma', 'GlobalRmaPage.jsx');
const filtersFile = path.join(root, 'frontend', 'src', 'pages', 'reports', 'rma', 'GlobalRmaFilters.jsx');
const marker = 'ATOMOS_HK_APAC_2026';
const stamp = new Date().toISOString().replace(/[.:]/g,'-');
const backupRoot = path.join(root, `backup-global-rma-hk-apac-${stamp}`);

const files = [backend, controller, frontend, filtersFile];
for(const f of files){if(!fs.existsSync(f)){throw Error(`Required file not found: ${f}. Run from repository root with backend/ and frontend/.`);}}
let b = fs.readFileSync(backend, 'utf8');
let c = fs.readFileSync(controller, 'utf8');
let f = fs.readFileSync(frontend, 'utf8');
let ff = fs.readFileSync(filtersFile, 'utf8');
function once(str, from, to, what) {
 if(str.includes(to)) return str;
 const pos=str.indexOf(from); if(pos<0) throw Error(`Anchor missing (${what}), patch not applied. Current code may need manual merge.`);
 if(str.indexOf(from,pos+from.length)>=0) throw Error(`Multiple anchors (${what}), patch not applied.`);
 return str.slice(0,pos)+to+str.slice(pos+from.length);
}
function between(str,start,end,replacement,what){
 const a=str.indexOf(start);const z=str.indexOf(end,a+start.length);
 if(a<0||z<0)throw Error(`Block not found: ${what}`);
 return str.slice(0,a)+replacement+str.slice(z);
}
if (b.includes(marker)) {
  const oldBackend = '    sourceRecordRegion: cleanText(getValue(row, ["Region"])),\n';
  const oldFrontend = '  { key: "sourceRecordRegion", label: "Original Region" },\n';
  let changed = false;
  if (b.includes(oldBackend)) { b = b.replace(oldBackend, ''); changed = true; }
  if (f.includes(oldFrontend)) { f = f.replace(oldFrontend, ''); changed = true; }
  if (changed) {
    for (const file of [backend, frontend]) {
      const rel = path.relative(root, file);
      const dst = path.join(backupRoot, rel);
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.copyFileSync(file, dst);
    }
    fs.writeFileSync(backend, b);
    fs.writeFileSync(frontend, f);
    console.log('PASS HK integration updated: obsolete Region field and table column removed. Backup:', backupRoot);
  } else {
    console.log('HK/APAC already integrated without obsolete Region mapping. No source changes.');
  }
  process.exit(0);
}

// Add a backwards-compatible region resolution; original USA/EMEA meaning unchanged.
b=once(b,
`  if (text.includes("EMEA")) {\n    return "EMEA";\n  }\n\n  return "USA";`,
`  if (text === "HK" || text === "HONG KONG") return "HK";\n  if (text.startsWith("APAC")) return "APAC";\n  if (text.includes("EMEA")) {\n    return "EMEA";\n  }\n\n  return "USA";`, 'normalizeRegion');

// Normalize APAC's distinct column names without changing sheet headers.
b=once(b,`    "Entry Date",\n    "Entry Date 2",`,`    "Entry Date",\n    "Date Issued",\n    "Entry Date 2",`, 'APAC date header');
b=once(b,`      "RMA Number",\n      "RMA No",`,`      "RMA Number",\n      "RMA",\n      "RMA No",`, 'APAC RMA identifier');
b=once(b,`      "Company (if Applicable)",`,`      "Service Company",\n      "Company (if Applicable)",`, 'APAC service company');
b=once(b,`    getValue(row, ["City"]),`,`    getValue(row, ["City", "Town, County"]),`, 'APAC location');

// Explicitly capture HK ticket; it is not equivalent to an RMA number.
b=once(b,`    rmaNumber,\n\n    entryDate:`,`    rmaNumber,\n    ticketNumber: cleanText(getValue(row, ["Ticket"])),\n\n    entryDate:`, 'HK ticket');

// Make the source tab explicit (e.g. APAC RMA) without altering source region.
b=once(b,`  rowNumber,\n) {\n  const region = normalizeRegion(sourceRegion);`,`  rowNumber,\n  sourceTab = sourceRegion,\n) {\n  const region = normalizeRegion(sourceRegion);`, 'sourceTab argument');
b=once(b,`    sourceTab: sourceRegion,\n    sourceRegion: region,`,`    sourceTab,\n    sourceRegion: region,`, 'sourceTab response');

// Only APAC/HK, which lack a final-action field, use Unknown rather than falsely asserting Pending.
const regionalHelper=`/* ${marker}: New source tabs do not share the USA/EMEA resolution schema. */\nfunction normalizeAdditionalGlobalRmaRow(row, sourceRegion, rowNumber, tabName) {\n  const result = normalizeGlobalRmaRow(row, sourceRegion, rowNumber, tabName);\n  const hasResolutionEvidence = Boolean(\n    cleanText(result.actionRaw) || cleanText(result.processedDate) ||\n    cleanText(result.replacementOrderNumber) || cleanText(result.replacementSku) ||\n    cleanText(result.replacementSerialNumber)\n  );\n  if (!hasResolutionEvidence && result.rmaStatus === "Pending") {\n    result.rmaStatus = "Unknown";\n  }\n  return result;\n}\n\n`;
b=once(b,`function isMeaningfulRow(row) {`,regionalHelper+`function isMeaningfulRow(row) {`,'additional region normalizer');

b=once(b,`        row.rmaNumber,
        row.product,`,`        row.rmaNumber,
        row.ticketNumber,
        row.product,`, 'HK ticket search');

// Include the new regions in all existing aggregation calculations.
b=once(b,`  const regions = ["USA", "EMEA"];`,`  const regions = ["USA", "EMEA", "HK", "APAC"];`,'warranty regions');
b=once(b,`  const EMEA = buildRegionSummary("EMEA");\n\n  return {\n    USA,\n    EMEA,`,`  const EMEA = buildRegionSummary("EMEA");\n  const HK = buildRegionSummary("HK");\n  const APAC = buildRegionSummary("APAC");\n\n  return {\n    USA,\n    EMEA,\n    HK,\n    APAC,`,'region summaries');
b=once(b,`    totalEmea: rows\n      .filter(\n        (row) => row.region === "EMEA",\n      )\n      .reduce(\n        (sum, row) =>\n          sum +\n          Math.max(\n            1,\n            Number(row.quantity || 1),\n          ),\n        0,\n      ),`,`    totalEmea: rows\n      .filter((row) => row.region === "EMEA")\n      .reduce((sum, row) => sum + Math.max(1, Number(row.quantity || 1)), 0),\n\n    totalHk: rows\n      .filter((row) => row.region === "HK")\n      .reduce((sum, row) => sum + Math.max(1, Number(row.quantity || 1)), 0),\n\n    totalApac: rows\n      .filter((row) => row.region === "APAC")\n      .reduce((sum, row) => sum + Math.max(1, Number(row.quantity || 1)), 0),`,'regional KPIs');

// Expand the Google Sheets fetch in parallel. All source tabs remain read-only.
b=once(b,`const emeaTab =\n  process.env.GLOBAL_RMA_EMEA_TAB || "EMEA";`,`const emeaTab =\n  process.env.GLOBAL_RMA_EMEA_TAB || "EMEA";\n\nconst hkTab = process.env.GLOBAL_RMA_HK_TAB || "HK";\nconst apacTab = process.env.GLOBAL_RMA_APAC_TAB || "APAC RMA";`,'new tab settings');
b=once(b,`const [usaSourceRows, emeaSourceRows] = await Promise.all([`,`const [usaSourceRows, emeaSourceRows, hkSourceRows, apacSourceRows] = await Promise.all([`,'sheet requests array');
b=once(b,`    readSheetRows({\n      spreadsheetId,\n      tabName: emeaTab,\n    }),\n  ]);`,`    readSheetRows({\n      spreadsheetId,\n      tabName: emeaTab,\n    }),\n    readSheetRows({ spreadsheetId, tabName: hkTab }),\n    readSheetRows({ spreadsheetId, tabName: apacTab }),\n  ]);`,'HK/APAC requests');
b=once(b,`  const rows = [...usaRows, ...emeaRows];`,`  const hkRows = hkSourceRows\n    .map((row, index) => normalizeAdditionalGlobalRmaRow(row, "HK", row.__sheetRowNumber || index + 2, hkTab))\n    .filter(isMeaningfulRow);\n\n  const apacRows = apacSourceRows\n    .map((row, index) => normalizeAdditionalGlobalRmaRow(row, "APAC", row.__sheetRowNumber || index + 2, apacTab))\n    .filter(isMeaningfulRow);\n\n  const rows = [...usaRows, ...emeaRows, ...hkRows, ...apacRows];`, 'combined source rows');
b=once(b,`      EMEA: emeaTab,\n    },`,`      EMEA: emeaTab,\n      HK: hkTab,\n      APAC: apacTab,\n    },`,'tab metadata');
b=once(b,`      EMEA: emeaRows.length,\n      total: rows.length,`,`      EMEA: emeaRows.length,\n      HK: hkRows.length,\n      APAC: apacRows.length,\n      total: rows.length,`,'source counters');
b=once(b,`      \`Merged \${usaRows.length} USA rows and \` +\n      \`\${emeaRows.length} EMEA rows in backend memory.\`,`,`      \`Merged \${usaRows.length} USA, \${emeaRows.length} EMEA, \` +\n      \`\${hkRows.length} HK and \${apacRows.length} APAC records in backend memory.\`,`, 'summary message');

// Controller exposes per-region counts even before the first sync.
c=c.replace(/(sourceCounts:\s*\{\s*USA:\s*0,\s*EMEA:\s*0,)(\s*total:)/g,'$1\n    HK: 0,\n    APAC: 0,$2');

// Frontend uses the analytics.byRegion produced by the backend rather than hard-coded USA/EMEA.
f=once(f,`        {\n          name: "EMEA",\n          value:\n            analytics.totalEmea || 0,\n        },`,`        {\n          name: "EMEA",\n          value:\n            analytics.totalEmea || 0,\n        },\n        { name: "HK", value: analytics.totalHk || 0 },\n        { name: "APAC", value: analytics.totalApac || 0 },`,'chart fallback');
f=once(f,`          ["USA", "EMEA"].includes(`,`          ["USA", "EMEA", "HK", "APAC"].includes(`,'chart region filter');
f=once(f,`      analytics.totalEmea,\n    ],`,`      analytics.totalEmea,\n      analytics.totalHk,\n      analytics.totalApac,\n    ],`,'chart memo dependencies');
f=once(f,`        Metric: "EMEA RMA",\n        Value: analytics.totalEmea || 0,\n      },`,`        Metric: "EMEA RMA",\n        Value: analytics.totalEmea || 0,\n      },\n      { Metric: "HK RMA", Value: analytics.totalHk || 0 },\n      { Metric: "APAC RMA", Value: analytics.totalApac || 0 },`,'Excel KPI summary');
f=once(f,`        description="Unified USA and EMEA RMA analysis from two Google Sheet tabs."`,`        description="Unified USA, EMEA, HK and APAC RMA analysis from four Google Sheet tabs."`,'report description');
f=once(f,`          hint="Filtered USA and EMEA records"`,`          hint="Filtered USA, EMEA, HK and APAC records"`,'total KPI hint');
f=once(f,`        <MetricCard\n          title="Replaced"`,`        <MetricCard\n          title="HK RMA"\n          value={analytics.totalHk || 0}\n          hint="HK source records"\n          icon={Globe2}\n        />\n\n        <MetricCard\n          title="APAC RMA"\n          value={analytics.totalApac || 0}\n          hint="APAC source records"\n          icon={Globe2}\n        />\n\n        <MetricCard\n          title="Replaced"`,'HK and APAC metric cards');
f=once(f,`title="USA / EMEA RMA Distribution"`,`title="USA / EMEA / HK / APAC RMA Distribution"`,'region chart title');
f=once(f,`              Merged USA and EMEA data`,`              Merged USA, EMEA, HK and APAC data`,'table header');
// Non-destructive extra columns in the shared table. Existing table order otherwise unchanged.
f=once(f,`  {\n    key: "entryDate",\n    label: "Date",\n  },`,`  { key: "ticketNumber", label: "Ticket (HK)" },\n  {\n    key: "entryDate",\n    label: "Date",\n  },`,'HK reference columns');

ff=once(ff,`            USA and EMEA Google Sheet records are merged into one report.`,`            USA, EMEA, HK and APAC Google Sheet records are merged into one report.`, 'filters help text');

// No partial changes: prepare and validate all four files before writing any changes.
if(!b.includes(marker) || !f.includes('HK RMA') || !f.includes('APAC RMA'))throw Error('Patch sanity check failed.');
for(const file of files){const rel=path.relative(root,file);const dst=path.join(backupRoot,rel);fs.mkdirSync(path.dirname(dst),{recursive:true});fs.copyFileSync(file,dst);}
fs.writeFileSync(backend,b);fs.writeFileSync(controller,c);fs.writeFileSync(frontend,f);
fs.writeFileSync(filtersFile,ff);
console.log('PASS HK/APAC patch applied. Backup:',backupRoot);
console.log('Patched backend service, controller counts, frontend GlobalRmaPage.jsx and filters.');
console.log('No Google Sheet source cells were changed.');
