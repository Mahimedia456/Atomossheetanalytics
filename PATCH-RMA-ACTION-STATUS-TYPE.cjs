/**
 * ATOMOS_RMA_ACTION_STATUS_TYPE_20261222
 * Surgical source patch: exact Google Sheet categorical values for Global RMA.
 * Does not touch warranty logic, Rush RMA code, Google Sheet, database or .env.
 * Usage: node PATCH-RMA-ACTION-STATUS-TYPE.cjs <project-or-staging-root>
 */
const fs = require('node:fs');
const path = require('node:path');
const root = process.argv[2] ? path.resolve(process.argv[2]) : process.cwd();
const files = {
  svc: path.join(root,'backend/src/services/globalRmaSheetService.js'),
  page: path.join(root,'frontend/src/pages/reports/rma/GlobalRmaPage.jsx'),
  filters: path.join(root,'frontend/src/pages/reports/rma/GlobalRmaFilters.jsx'),
};
const marker = 'ATOMOS_RMA_ACTION_STATUS_TYPE_20261222';
const data = {};
for (const [key, filename] of Object.entries(files)) {
  if(!fs.existsSync(filename)) throw Error(`Missing expected file: ${filename}`);
  data[key] = fs.readFileSync(filename,'utf8');
}
const patched = [data.svc.includes(marker), data.page.includes(marker), data.filters.includes(marker)];
if (patched.every(Boolean)) {
  console.log('ALREADY_APPLIED: RMA Action, Status and Type exact source mapping');
  process.exit(0);
}
if (patched.some(Boolean)) throw Error('Partial integration detected; refusing to overwrite. Review current source files.');
function once(src, match, replace, label) {
  const rx = match instanceof RegExp ? new RegExp(match.source, match.flags.replace('g','')) : match;
  const allRx = new RegExp(rx.source, rx.flags.includes('g') ? rx.flags : rx.flags + 'g');
  const found = Array.from(src.matchAll(allRx)).length;
  if(found !== 1) throw Error(`Unsafe anchor for ${label} (matched ${found}, expected 1). No source files changed.`);
  return src.replace(rx, (...args) => typeof replace === 'function' ? replace(...args) : replace);
}
let s=data.svc;
s=once(s,
  /  const actionTaken =\s*normalizeActionTaken\(actionRaw\);\s*const rmaStatus = deriveRmaStatus\(\{[\s\S]*?\}\);/,
  `  /* ${marker}: Do not recategorize the Action dropdown or infer RMA Status.\n   * USA/EMEA source rows have real Action, RMA Status and RMA Type columns.\n   * Other source tabs without an RMA Status value must not get an invented one.\n   */\n  const actionTaken = cleanText(actionRaw);\n  const rmaStatus = ["USA", "EMEA"].includes(region)\n    ? cleanText(getValue(row, ["RMA Status"]))\n    : "";`,
  'exact Action/RMA Status mapping');

s=once(s, /    rmaType: rmaType \|\| "Unknown",/, '    rmaType,', 'exact RMA Type property');
// Existing summary cards remain valid while the public actionTaken field is exactly source text.
s=s.replaceAll('row.actionTaken === "Replaced"','normalizeActionTaken(row.actionTaken) === "Replaced"')
   .replaceAll('row.actionTaken === "Repaired"','normalizeActionTaken(row.actionTaken) === "Repaired"');
// Source contains several distinct Pending ... values, not one derived Pending label.
s=s.replaceAll('row.rmaStatus === "Pending"','/^pending/i.test(cleanText(row.rmaStatus))')
   .replaceAll('row.rmaStatus !== "Pending"','(Boolean(cleanText(row.rmaStatus)) && !/^pending/i.test(cleanText(row.rmaStatus)))');
// Charts display actual nonblank source values. No fabricated Unknown slice.
s=once(s,/    byRmaStatus: countBy\(\s*rows,\s*"rmaStatus",/, '    byRmaStatus: countBy(\n      rows.filter((row) => cleanText(row.rmaStatus)),\n      "rmaStatus",', 'RMA Status chart');
s=once(s,/    byActionTaken: countBy\(\s*rows,\s*"actionTaken",/, '    byActionTaken: countBy(\n      rows.filter((row) => cleanText(row.actionTaken)),\n      "actionTaken",', 'Action Taken chart');
s=once(s,/    byRmaType: countBy\(rows, "rmaType", \{/, '    byRmaType: countBy(rows.filter((row) => cleanText(row.rmaType)), "rmaType", {', 'RMA Type chart');
let p=data.page;
p=once(p,/  rmaStatus: "",\s*actionTaken: "",/, '  rmaStatus: "",\n  rmaType: "",\n  actionTaken: "",', 'RMA Type filter state');
p=once(p,/    rmaStatus: "10",\s*actionTaken: "10",/, '    rmaStatus: "10",\n    rmaType: "10",\n    actionTaken: "10",', 'RMA Type chart limit');
p=once(p,/  const actionRows = useMemo\(/,`  /* ${marker}: RMA Type chart uses the exact source values. */\n  const rmaTypeRows = useMemo(\n    () => applyChartLimit(analytics.byRmaType || [], chartLimits.rmaType),\n    [analytics.byRmaType, chartLimits.rmaType],\n  );\n\n  const actionRows = useMemo(`,'RMA Type chart data');
const rmaChart=`        {/* ${marker}: exact source RMA Type distribution */}
        <ChartCard
          title="RMA by Type"
          subtitle="RMA Type values directly from USA and EMEA: Regular, DTC and other sheet options"
          limit={chartLimits.rmaType}
          onLimitChange={(value) => updateChartLimit("rmaType", value)}
          height={360}
        >
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={rmaTypeRows}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                innerRadius={65}
                outerRadius={105}
                label={PieLabel}
              >
                {rmaTypeRows.map((_, index) => (
                  <Cell key={"rma-type-" + index} fill={COLORS[index % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip content={<DarkTooltip valueLabel="RMA" />} />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>

`;
p=once(p,/        <ChartCard\s+title="RMA by Customer Channel"/,rmaChart+'        <ChartCard\n          title="RMA by Customer Channel"','RMA Type chart insertion');
let f=data.filters;
f=once(f,/        <SelectFilter\s+label="RMA status"/,`        {/* ${marker}: separate RMA Type values from the source dropdown */}
        <SelectFilter
          label="RMA Type"
          name="rmaType"
          value={filters.rmaType}
          options={options.rmaTypes || []}
          onChange={onChange}
          allLabel="All RMA types"
        />

        <SelectFilter
          label="RMA status"`,'RMA Type SelectFilter');

// Validate outputs before changing any source file.
if (!s.includes(marker)||!p.includes(marker)||!f.includes(marker)) throw Error('Output marker check failed.');
for (const [filename,content] of [[files.svc,s],[files.page,p],[files.filters,f]]) {
  fs.writeFileSync(filename,content,'utf8');
}
console.log('RMA_SOURCE_CATEGORY_PATCH_PASS: exact Action, RMA Status, RMA Type + filter + chart; warranty untouched');
