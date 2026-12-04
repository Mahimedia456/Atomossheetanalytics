/*
 * Atomos Feature Requests + exact Fault Category batch.
 * Run only against a disposable staging root (the PowerShell installer does this).
 * It intentionally preserves existing report page markup and source Google Sheets.
 */
const fs = require('fs');
const path = require('path');
const cp = require('child_process');
const root = process.cwd();
const here = __dirname;
const oldHKPatch = path.join(here, 'PATCH-HK-APAC.cjs');
const marker = 'ATOMOS_FEATURE_FAULT_20261204_V1';
const file = (rel) => path.join(root, rel);
function read(rel) { return fs.readFileSync(file(rel), 'utf8'); }
function write(rel, content) { fs.mkdirSync(path.dirname(file(rel)), {recursive: true}); fs.writeFileSync(file(rel), content); }
function replaceOne(s, needle, addition, label) {
  if (s.includes("\r\n")) { needle = needle.replace(/\r?\n/g, "\r\n"); addition = addition.replace(/\r?\n/g, "\r\n"); }
  const start = s.indexOf(needle);
  if (start < 0 || s.indexOf(needle, start + needle.length) >= 0) {
    throw Error(`Expected one unambiguous anchor for ${label}; refusing to update files.`);
  }
  return s.slice(0, start) + addition + s.slice(start + needle.length);
}
// First stage HK/APAC if the user has not yet applied that separate patch.
const servicePath = 'backend/src/services/globalRmaSheetService.js';
{
  const result = cp.spawnSync(process.execPath, [oldHKPatch], {cwd: root, stdio: 'inherit'});
  if (result.status !== 0) throw Error(`HK/APAC prerequisite patch failed: ${result.status}`);
}
let rma = read(servicePath);
if (!rma.includes(marker)) {
  const old = `  const faultCategory =\n    deriveFaultCategory(\n      \`\${faultDescription} \${roNotes}\`,\n    );`;
  const updated = `  /* ${marker}\n   * Use the exact sheet's Fault Category instead of inferring it from\n   * Return Reason, Notes, or the old Fault Description column.\n   * When blank, do not fabricate a diagnosis or category.\n   */\n  const faultCategory = cleanText(getValue(row, ["Fault Category"])) || "Uncategorized";`;
  rma = replaceOne(rma, old, updated, 'Global RMA fault category direct source');
  // Every existing analytics/chart/filter/table already references row.faultCategory.
}
let ticket = read('backend/src/controllers/ticketController.js');
if (!ticket.includes(marker)) {
  ticket += `\n/* ${marker}: Feature Request report shares the Ticket source cache. */\nfunction classifyFeaturePriority(summary) {\n  const text = String(summary || "");\n  const match = text.match(/\\b(?:high|medium|low|critical)\\s*[- ]?priority\\b|\\bpriority\\s*[:\\-]?\\s*(?:high|medium|low|critical)\\b/i);\n  if (!match) return "Not specified";\n  if (/\\b(high|critical)\\b/i.test(match[0])) return "High";\n  if (/\\bmedium\\b/i.test(match[0])) return "Medium";\n  return "Low";\n}\n\nfunction counter(rows, key) {\n  const counts = new Map();\n  rows.forEach((row) => {\n    const name = String(row[key] || "Unknown").trim() || "Unknown";\n    counts.set(name, (counts.get(name) || 0) + 1);\n  });\n  return Array.from(counts.entries()).map(([name, value]) => ({ name, value }));\n}\n\nexport async function getFeatureRequestReport(req, res) {\n  try {\n    if (!ticketCache.syncedAt) await refreshTicketCache();\n    const dateFrom = String(req.query.dateFrom || "").trim();\n    const dateTo = String(req.query.dateTo || "").trim();\n    if ((dateFrom && !/^\\d{4}-\\d{2}-\\d{2}$/.test(dateFrom)) ||\n        (dateTo && !/^\\d{4}-\\d{2}-\\d{2}$/.test(dateTo))) {\n      return res.status(400).json({ ok: false, message: "Dates must use YYYY-MM-DD." });\n    }\n    if (dateFrom && dateTo && dateFrom > dateTo) {\n      return res.status(400).json({ ok: false, message: "Date from cannot be after date to." });\n    }\n    const withSummary = ticketCache.rows.filter((row) =>\n      String(row.featureRequestSummary || "").trim(),\n    );\n    const filtered = filterTickets(withSummary, { fromDate: dateFrom, toDate: dateTo });\n    const rows = filtered.map((row) => ({\n      ticketNumber: row.ticketNumber,\n      date: row.date,\n      region: row.region,\n      tse: row.tse,\n      product: row.product,\n      subject: row.subject,\n      summary: String(row.featureRequestSummary || "").trim(),\n      priority: classifyFeaturePriority(row.featureRequestSummary),\n      monthKey: /^\\d{4}-\\d{2}/.test(row.date || "") ? row.date.slice(0, 7) : "Unknown",\n    }));\n    rows.sort((a, b) => String(b.date).localeCompare(String(a.date)));\n    const byPriority = counter(rows, "priority").sort((a, b) =>\n      ["High", "Medium", "Low", "Not specified"].indexOf(a.name) -\n      ["High", "Medium", "Low", "Not specified"].indexOf(b.name),\n    );\n    const byMonth = counter(rows, "monthKey")\n      .filter((item) => item.name !== "Unknown")\n      .sort((a, b) => a.name.localeCompare(b.name));\n    const byProduct = counter(rows, "product").sort((a, b) => b.value - a.value);\n    const total = rows.length;\n    const limit = getRequestedLimit(req.query.limit, 8000);\n    res.json({\n      ok: true, source: ticketCache.source, syncedAt: ticketCache.syncedAt,\n      total, totalSourceRows: withSummary.length,\n      analytics: {\n        highPriority: rows.filter((row) => row.priority === "High").length,\n        priorityUnspecified: rows.filter((row) => row.priority === "Not specified").length,\n        byPriority, byMonth, byProduct,\n      },\n      rows: rows.slice(0, limit), rowsLimited: rows.length > limit,\n    });\n  } catch (error) {\n    console.error("Feature Request report error:", error);\n    res.status(500).json({ ok: false, message: error.message || "Feature Request report failed" });\n  }\n}\n`;
}
let index = read('backend/src/index.js');
if (!index.includes('featureRequestRoutes')) {
  index = replaceOne(index,
    'import ticketRoutes from "./routes/ticketRoutes.js";',
    'import ticketRoutes from "./routes/ticketRoutes.js";\nimport featureRequestRoutes from "./routes/featureRequestRoutes.js";',
    'backend new route import');
  index = replaceOne(index,
    'app.use("/api/tickets", ticketRoutes);',
    'app.use("/api/tickets", ticketRoutes);\napp.use("/api/feature-requests", featureRequestRoutes);',
    'backend route registration');
}
let app = read('frontend/src/App.jsx');
if (!app.includes('FeatureRequestsPage')) {
  app = replaceOne(app,
    'import TicketAnalyticsPage from "./pages/reports/tickets/TicketAnalyticsPage";',
    'import TicketAnalyticsPage from "./pages/reports/tickets/TicketAnalyticsPage";\nimport FeatureRequestsPage from "./pages/reports/feature-requests/FeatureRequestsPage";',
    'frontend feature page import');
  app = replaceOne(app,
    '        <Route\n          path="/reports/rma"',
    '        <Route\n          path="/reports/feature-requests"\n          element={\n            <ProtectedRoute permission="tickets:view">\n              <FeatureRequestsPage />\n            </ProtectedRoute>\n          }\n        />\n\n        <Route\n          path="/reports/rma"',
    'feature page route');
}
let layout = read('frontend/src/layouts/AppLayout.jsx');
if (!layout.includes('title: "Feature Requests"')) {
  layout = replaceOne(layout,
    '  {\n    title: "Global RMA",\n    path: "/reports/rma",\n  },',
    '  {\n    title: "Feature Requests",\n    path: "/reports/feature-requests",\n  },\n  {\n    title: "Global RMA",\n    path: "/reports/rma",\n  },',
    'Feature Requests nav before Global RMA');
}
const outputFiles = {
  [servicePath]: rma,
  'backend/src/controllers/ticketController.js': ticket,
  'backend/src/index.js': index,
  'frontend/src/App.jsx': app,
  'frontend/src/layouts/AppLayout.jsx': layout,
};
for (const [rel, content] of Object.entries(outputFiles)) {
  write(rel, content);
}
// Allow an existing feature file when it is exactly our payload or when it
// exposes the same contract. NEVER overwrite an existing feature file.
// This is important for interrupted/partly staged earlier installers.
const compatibility = {
  'backend/src/routes/featureRequestRoutes.js': [
    /getFeatureRequestReport/, /syncTickets/, /router\.get\s*\(/,
    /router\.post\s*\(/, /export\s+default\s+router/,
  ],
  'frontend/src/services/featureRequestsApi.js': [
    /export\s+(?:async\s+)?function\s+fetchFeatureRequests\b/,
    /export\s+(?:async\s+)?function\s+syncFeatureRequests\b/,
    /feature-requests/,
  ],
  'frontend/src/pages/reports/feature-requests/FeatureRequestsPage.jsx': [
    /export\s+default/, /FeatureRequestsPage/, /fetchFeatureRequests/,
  ],
};
let reused = 0;
let added = 0;
for (const [rel, requirements] of Object.entries(compatibility)) {
  const dest = file(rel);
  const payload = path.join(here, 'payload', rel);
  if (fs.existsSync(dest)) {
    if (!fs.statSync(dest).isFile()) throw Error(`Existing feature path is not a file: ${rel}`);
    const current = fs.readFileSync(dest, 'utf8');
    const expected = fs.readFileSync(payload, 'utf8');
    if (current !== expected && !requirements.every((check) => check.test(current))) {
      throw Error(`Existing file has a conflicting Feature Requests interface: ${rel}. ` +
        `Source was preserved. Review this file before merging.`);
    }
    console.log(`[Feature Requests] Preserved existing compatible file: ${rel}`);
    reused++;
    continue;
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(payload, dest);
  added++;
}
console.log(`PASS: FEATURE REQUEST PAGE + EXACT FAULT CATEGORY MAPPING + HK/APAC COMPATIBILITY (reused ${reused}, added ${added})`);
