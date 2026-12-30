"use strict";
const fs=require('node:fs'), path=require('node:path');
const root=path.resolve(process.argv[2]||__dirname);
const payload=path.resolve(process.argv[3]||path.join(__dirname,'payload'));
function read(p){const x=path.join(root,p);if(!fs.existsSync(x))throw Error('Required source file missing: '+p);return fs.readFileSync(x,'utf8').replace(/\r\n/g,'\n');}
function save(p,s){const x=path.join(root,p);fs.mkdirSync(path.dirname(x),{recursive:true});const old=fs.existsSync(x)?fs.readFileSync(x,'utf8'):'';const nl=old.includes('\r\n')?'\r\n':'\n';fs.writeFileSync(x,nl==='\n'?s:s.replace(/\n/g,nl));}
function swap(s,from,to,label){if(s.split(from).length!==2)throw Error('Safe insertion anchor missing or repeated in '+label+': '+from.slice(0,95));return s.replace(from,to);}
function alter(p,marker,fn){let s=read(p);if(s.includes(marker)){console.log('Already applied: '+p);return;}let out=fn(s);if(out===s)throw Error('No changes produced: '+p);save(p,out.trimEnd()+'\n'+marker+'\n');}
function create(p){const dst=path.join(root,p),src=path.join(payload,p);const b=fs.readFileSync(src);if(fs.existsSync(dst)){if(b.equals(fs.readFileSync(dst)))return;throw Error('Will not overwrite existing custom file: '+p);}fs.mkdirSync(path.dirname(dst),{recursive:true});fs.writeFileSync(dst,b);}
function snippet(p){return fs.readFileSync(path.join(payload,'_snippets',p),'utf8');}

alter('backend/src/services/satisfactionInternalNoteWriteService.js','// ATOMOS_SAT_AGENT_HELPERS_V1',s=>{
 s=swap(s,'    const commentColumn = headings.indexOf("comments");','    const commentColumn = headings.indexOf("comments");\n    const agentColumn = headings.indexOf("agent");','internalNoteWriteService');
 s=swap(s,'return { headerRowNumber: index + 1, ticketColumn, noteColumn, commentColumn };','return { headerRowNumber: index + 1, ticketColumn, noteColumn, commentColumn, agentColumn };','internalNoteWriteService');
 return s+'\nexport { getSheetsClient, getHeaders, sheetTabName, escapedTab, tidy, toText, columnLetter };';
});
create('backend/src/services/satisfactionAgentWriteService.js');
alter('backend/src/services/satisfactionSheetService.js','// ATOMOS_SAT_AGENT_SERVICE_V1',s=>{
 s=swap(s,'    internalNote: String(getValue(row, ["Internal Note", "internal note"]) ?? ""),','    internalNote: String(getValue(row, ["Internal Note", "internal note"]) ?? ""),\n    agent: clean(getValue(row, ["Agent", "agent"])),','satisfactionSheetService');
 s=swap(s,'    if (filters.rating && row.rating !== filters.rating) return false;','    if (filters.rating && row.rating !== filters.rating) return false;\n    if (filters.agent && row.agent !== filters.agent) return false;','satisfactionSheetService');
 s=swap(s,'row.comments, row.internalNote]','row.comments, row.internalNote, row.agent]','satisfactionSheetService');
 s=swap(s,'  return {\n    totalResponses: rows.length,',`  const agentMap = new Map();
  for (const row of rows) {
    const name = clean(row.agent);
    if (!name || !["Good", "Bad"].includes(row.rating)) continue;
    if (!agentMap.has(name)) agentMap.set(name, { name, good: 0, bad: 0, total: 0, goodRate: 0 });
    const item = agentMap.get(name);
    if (row.rating === "Good") item.good += 1;
    if (row.rating === "Bad") item.bad += 1;
    item.total += 1;
  }
  const byAgentRating = Array.from(agentMap.values()).map(item => ({
    ...item, goodRate: item.total ? Math.round(item.good / item.total * 1000) / 10 : 0,
  })).sort((a,b) => b.total - a.total || a.name.localeCompare(b.name));

  return {
    byAgentRating,
    totalResponses: rows.length,`,'satisfactionSheetService analytics');
 return swap(s,'    ratings: unique("rating"),','    ratings: unique("rating"),\n    agents: unique("agent"),','satisfactionSheetService options');
});
alter('backend/src/controllers/satisfactionController.js','// ATOMOS_SAT_AGENT_CONTROLLER_V1',s=>{
 s='import { writeSatisfactionAgent } from "../services/satisfactionAgentWriteService.js";\n'+s;
 const body=`export async function saveSatisfactionAgent(req, res) {
  try {
    const result = await writeSatisfactionAgent(req.body || {});
    satisfactionCache = {
      ...satisfactionCache,
      rows: satisfactionCache.rows.map((row) =>
        Number(row.sheetRowNumber) === result.sheetRowNumber && String(row.ticketId) === result.ticketId
          ? { ...row, agent: result.agent }
          : row,
      ),
    };
    res.setHeader("Cache-Control", "no-store, private");
    return res.json({ ok: true, ...result });
  } catch (error) {
    console.error("Satisfaction Agent save failed:", error.message);
    return res.status(error.status || 500).json({ ok: false, message: error.message || "Agent save failed" });
  }
}

`;
 return swap(s,'export async function syncSatisfaction(req, res) {',body+'export async function syncSatisfaction(req, res) {','satisfactionController');
});
alter('backend/src/routes/satisfactionRoutes.js','// ATOMOS_SAT_AGENT_ROUTE_V1',s=>{
 s=swap(s,'  saveSatisfactionInternalNote,','  saveSatisfactionInternalNote,\n  saveSatisfactionAgent,','satisfactionRoutes');
 return swap(s,'router.get(\n  "/",',`router.put(
  "/agent",
  requireAuth,
  requirePermission("satisfaction:view"),
  saveSatisfactionAgent
);

router.get(
  "/",`,'satisfactionRoutes');
});
alter('backend/src/services/moduleControlsService.js','// ATOMOS_SAT_AGENT_MODULE_BACKEND_V1',s=>swap(s,'  satisfaction: false,','  satisfaction: false,\n  satisfactionAgentPerformance: true,','moduleControlsService'));
alter('frontend/src/services/moduleControlsApi.js','// ATOMOS_SAT_AGENT_MODULE_FRONTEND_V1',s=>swap(s,'  satisfaction: false,','  satisfaction: false,\n  satisfactionAgentPerformance: true,','moduleControlsApi'));
alter('frontend/src/pages/private/ModuleControlsPage.jsx','// ATOMOS_SAT_AGENT_MODULE_PAGE_V1',s=>swap(s,'  ["satisfaction", "Satisfaction", "Customer satisfaction reports and AI"],','  ["satisfaction", "Satisfaction", "Customer satisfaction reports and AI"],\n  ["satisfactionAgentPerformance", "Satisfaction Agent Performance Chart", "Show or hide the Good vs Bad chart within Satisfaction"],','ModuleControlsPage'));
alter('frontend/src/services/chartSettingsCatalog.js','// ATOMOS_SAT_AGENT_CHART_CATALOG_V1',s=>swap(s,"'Good / Bad Comment Analysis']","'Good / Bad Comment Analysis','Agent Satisfaction Performance']",'chartSettingsCatalog'));
alter('frontend/src/services/satisfactionApi.js','// ATOMOS_SAT_AGENT_API_V1',s=>s+`
export async function saveSatisfactionAgent(row, agent, expectedAgent = String(row.agent ?? "")) {
  const { data } = await apiClient.put("/satisfaction/agent", {
    ticketId: row.ticketId,
    sheetRowNumber: row.sheetRowNumber,
    agent,
    expectedAgent,
    expectedComment: row.comments ?? row.comment ?? "",
  });
  return data;
}
`);
create('frontend/src/pages/reports/satisfaction/SatisfactionAgentEditor.jsx');

alter('frontend/src/pages/reports/satisfaction/SatisfactionPage.jsx','// ATOMOS_SAT_AGENT_PAGE_V1',s=>{
 s=swap(s,'CartesianGrid, Cell, Line as RechartsLine,','CartesianGrid, Cell, Legend, Line as RechartsLine,','SatisfactionPage imports');
 s=swap(s,'import SatisfactionReportTable from "./SatisfactionReportTable";','import SatisfactionReportTable from "./SatisfactionReportTable";\nimport { useModuleControls } from "../../../context/ModuleControlsContext";','SatisfactionPage imports');
 s=swap(s,'  saveSatisfactionInternalNote,','  saveSatisfactionInternalNote,\n  saveSatisfactionAgent,','SatisfactionPage api imports');
 s=swap(s,'export default function SatisfactionPage() {','export default function SatisfactionPage() {\n  const { modules } = useModuleControls();','SatisfactionPage');
 s=swap(s,'  const options =\n    report?.filters || {};',`  const options =
    report?.filters || {};

  const agentPerformanceData = useMemo(() => {
    const map = new Map();
    for (const row of rows) {
      const name = String(row.agent ?? "").trim();
      const rating = String(row.rating ?? "").trim();
      if (!name || (rating !== "Good" && rating !== "Bad")) continue;
      if (!map.has(name)) map.set(name, { name, good: 0, bad: 0 });
      const data = map.get(name);
      if (rating === "Good") data.good += 1;
      if (rating === "Bad") data.bad += 1;
    }
    return [...map.values()].sort((a, b) =>
      b.good + b.bad - a.good - a.bad || a.name.localeCompare(b.name)
    );
  }, [rows]);`,'SatisfactionPage options');
 s=swap(s,'  async function handleRefreshInternalNotes() {',`  async function handleSaveAgent(row, agent, expectedAgent) {
    const result = await saveSatisfactionAgent(row, agent, expectedAgent);
    setReport((oldReport) => oldReport ? {
      ...oldReport,
      rows: (oldReport.rows || []).map((item) =>
        Number(item.sheetRowNumber) === Number(result.sheetRowNumber) &&
        String(item.ticketId) === String(result.ticketId)
          ? { ...item, agent: result.agent }
          : item
      ),
    } : oldReport);
    return result;
  }

  async function handleRefreshInternalNotes() {`,'SatisfactionPage handler');
 s=swap(s,'        "Internal Note": row.internalNote || "",','        "Internal Note": row.internalNote || "",\n        "Agent": row.agent || "",','SatisfactionPage Excel');
 s=swap(s,'      { wch: 70 },','      { wch: 70 },\n      { wch: 24 },','SatisfactionPage Excel width');
 s=swap(s,'      <div data-pdf-section="true" data-pdf-table="true">',snippet('chart.jsx')+'      <div data-pdf-section="true" data-pdf-table="true">','SatisfactionPage charts');
 return swap(s,'                onSaveInternalNote={handleSaveInternalNote}','                onSaveInternalNote={handleSaveInternalNote}\n                onSaveAgent={handleSaveAgent}\n                agentOptions={options.agents || []}','SatisfactionPage Table');
});
alter('frontend/src/components/ChartCard.jsx','// ATOMOS_SAT_AGENT_PIE_CHARTCARD_V1',s=>{
 s=swap(s,'  data: chartSourceData,','  data: chartSourceData,\n  pieSeriesAsSlices = false,','ChartCard');
 return swap(s,'<SelectedChart key={selectedMode} mode={selectedMode} data={displayData}>','<SelectedChart key={selectedMode} mode={selectedMode} data={displayData} pieSeriesAsSlices={pieSeriesAsSlices}>','ChartCard');
});
alter('frontend/src/components/SelectedChart.jsx','// ATOMOS_SAT_AGENT_PIE_SERIES_V1',s=>{
 s=swap(s,'export default function SelectedChart({ mode = "original", children, data: providedData }) {','export default function SelectedChart({ mode = "original", children, data: providedData, pieSeriesAsSlices = false }) {','SelectedChart');
 s=swap(s,'if (series.length > 1) return <div','if (series.length > 1 && !pieSeriesAsSlices) return <div','SelectedChart');
 return swap(s,'    const pieRows = rows.map((row) => ({ ...row, __chartValue: Math.max(0, numeric(getField(row, s.key)) || 0) }));',`    const pieRows = series.length > 1 && pieSeriesAsSlices
      ? rows.flatMap(row => series.map(metric => ({
          ...row,
          __chartName: row.__chartName + " / " + metric.label,
          __chartValue: Math.max(0, numeric(getField(row, metric.key)) || 0),
        }))).filter(row => row.__chartValue > 0)
      : rows.map((row) => ({ ...row, __chartValue: Math.max(0, numeric(getField(row, s.key)) || 0) }));`,'SelectedChart');
});
alter('frontend/src/pages/reports/satisfaction/SatisfactionReportTable.jsx','// ATOMOS_SAT_AGENT_TABLE_V1',s=>{
 s=swap(s,'import { useEffect, useMemo, useState } from "react";','import { useEffect, useMemo, useState } from "react";\nimport SatisfactionAgentEditor from "./SatisfactionAgentEditor";','SatisfactionReportTable import');
 s=swap(s,'  onSaveInternalNote,\n  onRefreshFromSheet,','  onSaveInternalNote,\n  onSaveAgent,\n  agentOptions = [],\n  onRefreshFromSheet,','SatisfactionReportTable props');
 s=swap(s,'  const [noteRow, setNoteRow] = useState(null);','  const [noteRow, setNoteRow] = useState(null);\n  const [agentRow, setAgentRow] = useState(null);\n  const [savedAgents, setSavedAgents] = useState({});','SatisfactionReportTable state');
 s=swap(s,'  async function refreshInternalNotes() {',snippet('agenthelpers.jsx')+'  async function refreshInternalNotes() {','SatisfactionReportTable helpers');
 s=swap(s,'      setSavedNotes({});','      setSavedNotes({});\n      setSavedAgents({});','SatisfactionReportTable refresh');
 s=swap(s,'min-w-[1400px] table-fixed','min-w-[1600px] table-fixed','SatisfactionReportTable table');
 s=swap(s,'            <colgroup>\n              <col className="w-[8%]" />\n              <col className="w-[9%]" />\n              <col className="w-[9%]" />\n              <col className="w-[27%]" />\n              <col className="w-[27%]" />\n              <col className="w-[8%]" />\n              <col className="w-[12%]" />\n            </colgroup>',
 '            <colgroup>\n              <col className="w-[7%]" />\n              <col className="w-[9%]" />\n              <col className="w-[9%]" />\n              <col className="w-[23%]" />\n              <col className="w-[23%]" />\n              <col className="w-[13%]" />\n              <col className="w-[7%]" />\n              <col className="w-[9%]" />\n            </colgroup>', 'SatisfactionReportTable colgroup');
 s=swap(s,'                <th className="whitespace-nowrap px-2.5">\n                  Category\n                </th>','                <th className="whitespace-nowrap px-2.5">Agent</th>\n                <th className="whitespace-nowrap px-2.5">\n                  Category\n                </th>','SatisfactionReportTable header');
 s=swap(s,'                    colSpan={7}','                    colSpan={8}','SatisfactionReportTable colspan');
 s=swap(s,'                      <td className="whitespace-nowrap px-2.5">\n                        {getCategory(',snippet('agentcell.jsx')+'                      <td className="whitespace-nowrap px-2.5">\n                        {getCategory(','SatisfactionReportTable agent cell');
 return swap(s,'      {noteRow ? (\n        <SatisfactionInternalNoteEditor',snippet('agentmodal.jsx')+'      {noteRow ? (\n        <SatisfactionInternalNoteEditor','SatisfactionReportTable modal');
});
console.log('SATISFACTION_AGENT_PATCH_STAGED_PASS');
