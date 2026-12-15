#!/usr/bin/env node
/**
 * ATOMOS_RUSH_FEATURE_FILTERS_V1
 * Targeted patch of current source. Does NOT replace report pages wholesale.
 * Run in a copied/staging project tree. Refuses unrecognized/partial code.
 */
const fs = require('node:fs');
const path = require('node:path');
const PATCH = 'ATOMOS_RUSH_FEATURE_FILTERS_V1';
const here = process.cwd();
const targets = {
  rushUi: 'frontend/src/pages/reports/rush-rma/RushRmaFilters.jsx',
  rushService: 'backend/src/services/rmaSheetService.js',
  featureUi: 'frontend/src/pages/reports/feature-requests/FeatureRequestsPage.jsx',
  featureApi: 'frontend/src/services/featureRequestsApi.js',
  featureController: 'backend/src/controllers/ticketController.js',
};
function must(condition, message) { if (!condition) throw Error(message); }
function onceReplace(text, from, to, name) {
  must(text.includes(from), `${name}: expected code not found (source may have changed). No files written.`);
  must(text.indexOf(from) === text.lastIndexOf(from), `${name}: expected one match, found several. No files written.`);
  return text.replace(from, to);
}
function onceRegex(text, pattern, map, name) {
  const matches = [...text.matchAll(new RegExp(pattern.source, 'g' + (pattern.flags.includes('i') ? 'i' : '')) )];
  must(matches.length === 1, `${name}: expected exactly one match, found ${matches.length}. No files written.`);
  return text.replace(pattern, map);
}
function requireFile(rel) { const abs = path.join(here, rel); must(fs.existsSync(abs), `Required source missing: ${rel}. Apply Feature+Fault V3 first.`); return abs; }
const data = Object.fromEntries(Object.entries(targets).map(([name, rel]) => [name, fs.readFileSync(requireFile(rel), 'utf8')]));
const changes = [];

// Rush RMA: prevent a SKU or arbitrary sheet value from entering the Month selector.
// The backend and frontend both sanitize options; the actual RMA rows and totals stay unchanged.
if (!data.rushUi.includes(`/* ${PATCH}: Rush month dropdown */`)) {
  const helpers = `/* ${PATCH}: Rush month dropdown */\nconst RUSH_MONTH_SEQUENCE = [\n  'January', 'February', 'March', 'April', 'May', 'June',\n  'July', 'August', 'September', 'October', 'November', 'December',\n];\nfunction getRushMonthOptions(items) {\n  const selected = new Set((Array.isArray(items) ? items : []).map((value) => String(value || '').trim().toLowerCase()));\n  return RUSH_MONTH_SEQUENCE.filter((month) => selected.has(month.toLowerCase()));\n}\n\n`;
  data.rushUi = onceReplace(data.rushUi, 'function SelectField({', helpers + 'function SelectField({', 'Rush UI helper insertion');
  data.rushUi = onceRegex(data.rushUi, /(<SelectField\s+label="Month"[\s\S]*?options=\{\s*)options\.months\s*\|\|\s*\[\](\s*\})/, (_full, a, b) => `${a}getRushMonthOptions(options.months)${b}`, 'Rush Month selector');
  changes.push('Rush RMA month options: 12 valid calendar months sorted Jan-Dec');
}
if (!data.rushService.includes(`/* ${PATCH}: backend Rush months */`)) {
  const marker = 'export function buildRmaFilterOptions(';
  must(data.rushService.includes(marker), 'Rush service buildRmaFilterOptions missing. No files written.');
  const prefix = `/* ${PATCH}: backend Rush months */\nconst RUSH_MONTH_SEQUENCE = [\n  'January', 'February', 'March', 'April', 'May', 'June',\n  'July', 'August', 'September', 'October', 'November', 'December',\n];\n\n`;
  data.rushService = onceReplace(data.rushService, marker, prefix + marker, 'Rush service helper');
  data.rushService = onceRegex(data.rushService, /months:\s*unique\(\s*["']month["'],?\s*\),/, () => `months: RUSH_MONTH_SEQUENCE.filter((month) =>\n      unique('month').some((value) => value.toLowerCase() === month.toLowerCase())\n    ),`, 'Rush backend months');
  changes.push('Rush RMA API month options: reject malformed SKU/month values');
}

// Feature Request report product filter: source is the already-normalized Ticket product list.
if (!data.featureController.includes(`/* ${PATCH}: product-aware Feature Request filter */`)) {
  const from = '    const filtered = filterTickets(withSummary, { fromDate: dateFrom, toDate: dateTo });';
  const to = `    /* ${PATCH}: product-aware Feature Request filter */\n    const product = String(req.query.product || '').trim();\n    const products = Array.from(new Set(\n      withSummary.flatMap((row) =>\n        String(row.product || '').split(',').map((item) => item.trim()).filter(Boolean)\n      )\n    )).sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));\n    const datedRows = filterTickets(withSummary, { fromDate: dateFrom, toDate: dateTo });\n    const filtered = product\n      ? datedRows.filter((row) => String(row.product || '').split(',')\n          .some((name) => name.trim().toLowerCase() === product.toLowerCase()))\n      : datedRows;`;
  data.featureController = onceReplace(data.featureController, from, to, 'Feature backend product filter');
  data.featureController = onceReplace(data.featureController,
    '      rows: rows.slice(0, limit), rowsLimited: rows.length > limit,',
    '      filters: { products },\n      rows: rows.slice(0, limit), rowsLimited: rows.length > limit,',
    'Feature backend products response');
  changes.push('Feature Requests API accepts product and returns stable product list');
}
if (!data.featureApi.includes(`/* ${PATCH}: product query */`)) {
  data.featureApi = onceRegex(data.featureApi,
    /fetchFeatureRequests\(\{\s*dateFrom\s*=\s*"",\s*dateTo\s*=\s*"",\s*limit\s*=\s*8000\s*\}/,
    () => 'fetchFeatureRequests({ dateFrom = "", dateTo = "", product = "", limit = 8000 }',
    'Feature request API arguments');
  data.featureApi = onceReplace(data.featureApi,
    '  params.set("limit", String(limit));',
    `  /* ${PATCH}: product query */\n  if (product) params.set('product', product);\n  params.set("limit", String(limit));`,
    'Feature API request query');
  changes.push('Feature Requests frontend API forwards product filter');
}
if (!data.featureUi.includes(`{/* ${PATCH}: product dropdown */}`)) {
  data.featureUi = onceReplace(data.featureUi,
    'const initialFilters = { dateFrom: "", dateTo: "" };',
    'const initialFilters = { dateFrom: "", dateTo: "", product: "" };',
    'Feature UI filter state');
  data.featureUi = onceReplace(data.featureUi,
    'const filterKey = `${filters.dateFrom}|${filters.dateTo}`;',
    'const filterKey = `${filters.dateFrom}|${filters.dateTo}|${filters.product}`;',
    'Feature UI memo key');
  data.featureUi = onceReplace(data.featureUi,
    '        dateTo: filters.dateTo,\n        limit: 8000,',
    '        dateTo: filters.dateTo,\n        product: filters.product,\n        limit: 8000,',
    'Feature UI API parameters');
  data.featureUi = onceReplace(data.featureUi,
    '  const byProduct = (analytics.byProduct || []).slice(0, 12);',
    `  const byProduct = (analytics.byProduct || []).slice(0, 12);\n  const productOptions = report?.filters?.products || [];`,
    'Feature UI options');
  data.featureUi = onceReplace(data.featureUi,
    'Filter requests by date</h2>',
    'Filter requests by date and product</h2>',
    'Feature UI filter caption');
  data.featureUi = onceReplace(data.featureUi,
    'className="mt-5 grid gap-4 sm:grid-cols-2"',
    'className="mt-5 grid gap-4 sm:grid-cols-3"',
    'Feature UI filter grid');
  const target = '          <DateField label="Date to" name="dateTo" value={filters.dateTo} onChange={(event) => setFilters((s) => ({ ...s, dateTo: event.target.value }))} />';
  const addon = `\n          {/* ${PATCH}: product dropdown */}\n          <label className="block min-w-0 space-y-2">\n            <span className="text-[11px] font-black uppercase tracking-[0.14em] text-zinc-500">Product</span>\n            <select\n              aria-label="Feature Request Product"\n              className="input min-h-[46px] w-full [color-scheme:dark]"\n              value={filters.product}\n              onChange={(event) => setFilters((current) => ({ ...current, product: event.target.value }))}\n            >\n              <option value="">All Products</option>\n              {productOptions.map((product) => (\n                <option key={product} value={product}>{product}</option>\n              ))}\n            </select>\n          </label>`;
  data.featureUi = onceReplace(data.featureUi, target, target + addon, 'Feature UI product dropdown insertion');
  changes.push('Feature Requests product dropdown filters KPIs, charts and records together');
}

// Only write after every validation/transformation succeeds.
for (const [name, rel] of Object.entries(targets)) {
  const abs = path.join(here, rel);
  const before = fs.readFileSync(abs, 'utf8');
  if (before !== data[name]) fs.writeFileSync(abs, data[name], 'utf8');
}
console.log(`PASS ${PATCH}: ${changes.length ? changes.join(' | ') : 'already applied, no changes'}`);
