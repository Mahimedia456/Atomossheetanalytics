"use strict";
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(process.argv[2] || process.cwd());
const assets = path.resolve(process.argv[3] || path.join(__dirname, "payload"));
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
const write = (f, s) => { const p = path.join(root, f); fs.mkdirSync(path.dirname(p), {recursive:true}); fs.writeFileSync(p, s, "utf8"); };
const norm = (s) => s.replace(/\r\n/g,"\n");
function update(file, callback) {
  const before = read(file);
  const crlf = before.includes("\r\n");
  const transformed = callback(norm(before));
  if (!transformed || typeof transformed !== "string") throw new Error("Invalid patch output: "+file);
  write(file, crlf ? transformed.replace(/\n/g,"\r\n") : transformed);
}
function replaceOnce(src, from, to, file) {
  if (!src.includes(from)) throw new Error(`Expected source anchor not found in ${file}: ${from.slice(0,100)}`);
  return src.replace(from,to);
}
function copyNew(file) {
  const source = fs.readFileSync(path.join(assets, file), "utf8");
  const target = path.join(root,file);
  if (fs.existsSync(target)) {
    if (fs.readFileSync(target,"utf8") !== source) throw new Error(`New service has different content already: ${file}`);
    return;
  }
  write(file,source);
}
copyNew("backend/src/services/satisfactionInternalNoteWriteService.js");

update("backend/src/services/satisfactionSheetService.js", (src)=>{
  const file="backend/src/services/satisfactionSheetService.js";
  if (!src.includes("sheetRowNumber: Number(row.__sheetRowNumber)")) {
    src=replaceOnce(src,"    comments,\n    comment: comments,",`    comments,\n    internalNote: String(getValue(row, ["Internal Note", "internal note"]) ?? ""),\n    sheetRowNumber: Number(row.__sheetRowNumber) || 0,\n    comment: comments,`,file);
  }
  if (!src.includes("row.internalNote]")) {
    src=replaceOnce(src,"[row.ticketId, row.category, row.rating, row.comments]", "[row.ticketId, row.category, row.rating, row.comments, row.internalNote]",file);
  }
  return src;
});

update("backend/src/controllers/satisfactionController.js", (src)=>{
  const file="backend/src/controllers/satisfactionController.js";
  if (!src.includes('import { writeSatisfactionInternalNote }')) {
    src='import { writeSatisfactionInternalNote } from "../services/satisfactionInternalNoteWriteService.js";\n'+src;
  }
  if (!src.includes('export async function saveSatisfactionInternalNote(')) {
    const addition=`export async function saveSatisfactionInternalNote(req, res) {
  try {
    const result = await writeSatisfactionInternalNote(req.body || {});
    // Keep this function instance's analytics cache in sync with the confirmed Sheet write.
    satisfactionCache = {
      ...satisfactionCache,
      rows: satisfactionCache.rows.map((row) =>
        Number(row.sheetRowNumber) === result.sheetRowNumber && String(row.ticketId) === result.ticketId
          ? { ...row, internalNote: result.internalNote }
          : row,
      ),
    };
    res.setHeader("Cache-Control", "no-store, private");
    return res.json({ ok: true, ...result });
  } catch (error) {
    console.error("Satisfaction Internal Note save failed:", error.message);
    return res.status(error.status || 500).json({ ok: false, message: error.message || "Internal Note save failed" });
  }
}

`;
    src=replaceOnce(src,'export async function syncSatisfaction(req, res) {',addition+'export async function syncSatisfaction(req, res) {',file);
  }
  return src;
});

update("backend/src/routes/satisfactionRoutes.js", (src)=>{
  const file="backend/src/routes/satisfactionRoutes.js";
  if (!src.includes('saveSatisfactionInternalNote,')) {
    src=replaceOnce(src,"  getSatisfactionReport,\n  syncSatisfaction,", "  getSatisfactionReport,\n  syncSatisfaction,\n  saveSatisfactionInternalNote,",file);
  }
  if (!src.includes('"/internal-note"')) {
    src=replaceOnce(src,'router.get(\n  "/",',`router.put(
  "/internal-note",
  requireAuth,
  requirePermission("satisfaction:view"),
  saveSatisfactionInternalNote
);

router.get(
  "/",`,file);
  }
  return src;
});

update("frontend/src/services/satisfactionApi.js",(src)=>{
  if (!src.includes('export async function saveSatisfactionInternalNote(')) {
    src+=`
export async function saveSatisfactionInternalNote(row, note, expectedNote = String(row.internalNote ?? "")) {
  const { data } = await apiClient.put("/satisfaction/internal-note", {
    ticketId: row.ticketId,
    sheetRowNumber: row.sheetRowNumber,
    note,
    expectedNote,
    expectedComment: row.comments ?? row.comment ?? "",
  });
  return data;
}
`;
  }
  return src;
});

update("frontend/src/pages/reports/satisfaction/SatisfactionPage.jsx",(src)=>{
  const file="frontend/src/pages/reports/satisfaction/SatisfactionPage.jsx";
  if (!src.includes('saveSatisfactionInternalNote,') && !src.includes('saveSatisfactionInternalNote,')) {
    src=replaceOnce(src,'  fetchSatisfactionReport,\n  syncSatisfaction,','  fetchSatisfactionReport,\n  syncSatisfaction,\n  saveSatisfactionInternalNote,',file);
  }
  if (!src.includes('async function handleSaveInternalNote(')) {
    const insert=`  async function handleSaveInternalNote(row, note, expectedNote) {
    const result = await saveSatisfactionInternalNote(row, note, expectedNote);
    setReport((oldReport) => oldReport ? {
      ...oldReport,
      rows: (oldReport.rows || []).map((item) =>
        Number(item.sheetRowNumber) === Number(result.sheetRowNumber) &&
        String(item.ticketId) === String(result.ticketId)
          ? { ...item, internalNote: result.internalNote }
          : item
      ),
    } : oldReport);
    return result;
  }

  async function handleRefreshInternalNotes() {
    await syncSatisfaction();
    await loadReport();
  }

`;
    src=replaceOnce(src,'  function exportExcel() {',insert+'  function exportExcel() {',file);
  }
  if (!src.includes('"Internal Note": row.internalNote || "",')) {
    src=replaceOnce(src,'        Rating:\n          row.rating || "",', '        Rating:\n          row.rating || "",\n\n        "Internal Note": row.internalNote || "",',file);
    src=replaceOnce(src,'      { wch: 80 },\n      { wch: 16 },','      { wch: 80 },\n      { wch: 16 },\n      { wch: 70 },',file);
  }
  if (!src.includes('onSaveInternalNote={handleSaveInternalNote}')) {
    src=replaceOnce(src,'                rows={rows}\n              />','                rows={rows}\n                onSaveInternalNote={handleSaveInternalNote}\n                onRefreshFromSheet={handleRefreshInternalNotes}\n              />',file);
  }
  return src;
});

copyNew("frontend/src/pages/reports/satisfaction/SatisfactionInternalNoteEditor.jsx");
const snippet = (name) => fs.readFileSync(path.join(assets, "_snippets", name), "utf8").replace(/\r\n/g, "\n").trimEnd();
update("frontend/src/pages/reports/satisfaction/SatisfactionReportTable.jsx", (src) => {
  const file = "frontend/src/pages/reports/satisfaction/SatisfactionReportTable.jsx";
  const marker = "ATOMOS_SATISFACTION_INTERNAL_NOTE_WITH_SUMMARY_V2";
  if (src.includes(marker)) return src;
  if (!src.includes("function AiAnalysisModal(") || !src.includes("View Summary") || !src.includes("<AiAnalysisModal")) {
    throw new Error("Existing View Summary button / AI popup missing. Aborting to protect the current report.");
  }
  function fix(from, to) { src = replaceOnce(src, from, to, file); }
  fix('  BrainCircuit,\n', '  BrainCircuit,\n  FilePenLine,\n  Plus,\n');
  fix('import {\n  analyzeSatisfactionResponse,\n} from "../../../services/aiSatisfactionApi";',
    'import {\n  analyzeSatisfactionResponse,\n} from "../../../services/aiSatisfactionApi";\nimport SatisfactionInternalNoteEditor from "./SatisfactionInternalNoteEditor";');
  fix('  rows = [],\n}) {', '  rows = [],\n  onSaveInternalNote,\n  onRefreshFromSheet,\n}) {');
  fix('  const normalizedRows =', snippet('state.txt') + '\n  const normalizedRows =');
  fix('            <div className="flex flex-wrap gap-2">', '            <div className="flex flex-wrap items-center gap-2">');
  fix('              ) : null}\n            </div>\n          </div>\n        </div>\n\n        <div className="min-w-0 max-w-full overflow-hidden">',
    '              ) : null}\n\n' + snippet('toolbar.txt') + '\n            </div>\n          </div>\n          {noteFeedback ? <p className="mt-3 text-xs font-bold text-emerald-400">{noteFeedback}</p> : null}\n          {noteError ? <p role="alert" className="mt-3 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-200">{noteError}</p> : null}\n        </div>\n\n        <div className="min-w-0 max-w-full overflow-x-auto">');
  fix('<table className="soft-table w-full table-fixed">', '<table className="soft-table w-full min-w-[1400px] table-fixed">');
  fix('              <col className="w-[8%]" />\n              <col className="w-[10%]" />\n              <col className="w-[10%]" />\n              <col className="w-[50%]" />\n              <col className="w-[10%]" />\n              <col className="w-[12%]" />',
    '              <col className="w-[8%]" />\n              <col className="w-[9%]" />\n              <col className="w-[9%]" />\n              <col className="w-[27%]" />\n              <col className="w-[27%]" />\n              <col className="w-[8%]" />\n              <col className="w-[12%]" />');
  fix('                <th className="px-2.5">\n                  Comments\n                </th>\n\n                <th className="whitespace-nowrap px-2.5">\n                  Category',
    '                <th className="px-2.5">\n                  Comments\n                </th>\n\n                <th className="px-2.5">\n                  Internal Note\n                </th>\n\n                <th className="whitespace-nowrap px-2.5">\n                  Category');
  fix('                    colSpan={6}', '                    colSpan={7}');
  fix('                      <td className="whitespace-nowrap px-2.5">\n                        {getCategory(\n                          row,\n                        ) || "-"}\n                      </td>',
    snippet('notecell.txt') + '\n\n                      <td className="whitespace-nowrap px-2.5">\n                        {getCategory(\n                          row,\n                        ) || "-"}\n                      </td>');
  fix('      {selectedRow ? (\n        <AiAnalysisModal\n          row={selectedRow}\n          onClose={() =>\n            setSelectedRow(null)\n          }\n        />\n      ) : null}\n    </>',
    '      {selectedRow ? (\n        <AiAnalysisModal\n          row={selectedRow}\n          onClose={() =>\n            setSelectedRow(null)\n          }\n        />\n      ) : null}\n' + snippet('modal.txt') + '\n    </>');
  return src + '\n// ' + marker + '\n';
});
console.log("SATISFACTION_INTERNAL_NOTE_WITH_VIEW_SUMMARY_STAGED_PASS");
