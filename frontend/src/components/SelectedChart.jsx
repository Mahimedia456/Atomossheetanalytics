import React from "react";
import {
  Bar as RechartsBar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Legend,
  Line as RechartsLine,
  LineChart,
  Pie as RechartsPie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const PALETTE = [
  "#00dcc5", "#38bdf8", "#22c55e", "#f59e0b", "#f97316",
  "#a855f7", "#ef4444", "#14b8a6", "#f43f5e", "#84cc16",
];

function componentName(element) {
  const type = element?.type;
  return String(type?.displayName || type?.render?.displayName || type?.render?.name || type?.name || "");
}

function walkElements(element, output = [], depth = 0) {
  if (depth > 30) return output;
  React.Children.forEach(element, (node) => {
    if (!React.isValidElement(node)) return;
    output.push(node);
    if (node.props?.children) walkElements(node.props.children, output, depth + 1);
  });
  return output;
}

function numeric(value) {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function valueText(value) {
  const n = numeric(value);
  return n === null ? "" : n.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

function getField(object, key) {
  if (typeof key === "function") {
    try { return key(object); } catch { return undefined; }
  }
  if (typeof key !== "string") return undefined;
  if (Object.prototype.hasOwnProperty.call(object, key)) return object[key];
  return key.split(".").reduce((current, part) => current?.[part], object);
}

function detectData(nodes, providedData) {
  if (Array.isArray(providedData)) return providedData;
  // Prefer a graph's declared data over unrelated helper nodes.
  const charts = nodes.filter((n) => /(?:Bar|Line|Area|Pie|Composed|Radar|Scatter)Chart/.test(componentName(n)));
  for (const node of [...charts, ...nodes]) {
    if (Array.isArray(node.props?.data)) return node.props.data;
  }
  return [];
}

/**
 * Public parser used by ChartCard for chart height/diagnostics.
 * Explicit data wins, then the existing Recharts element tree.
 * Never reads the backend or edits graph data.
 */
export function chartData(children, providedData = undefined) {
  const nodes = walkElements(children);
  const raw = detectData(nodes, providedData);
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const rows = raw.filter((row) => row && typeof row === "object" && !Array.isArray(row));
  if (!rows.length) return null;

  const elements = nodes.filter((node) => /^(Bar|Line|Area|Pie|Radar|Scatter)$/.test(componentName(node)));
  const pie = elements.find((node) => componentName(node) === "Pie");
  let series = elements.map((node) => ({
    key: node.props?.dataKey,
    label: String(node.props?.name || (typeof node.props?.dataKey === "string" ? node.props.dataKey : "Value")),
    color: node.props?.fill || node.props?.stroke || PALETTE[0],
  })).filter((item) => typeof item.key === "string" && item.key);

  // Charts may use wrapped or forwardRef components whose display names are absent.
  // Derive a numeric series from the real rows rather than silently reverting to Original.
  if (!series.length) {
    const keys = Object.keys(rows[0]);
    const numericKeys = keys.filter((key) => !/^(id|year|month|date|ticket|number|serial|index)$/i.test(key) && rows.some((row) => numeric(getField(row, key)) !== null));
    const chosen = numericKeys.includes("value") ? ["value"] : numericKeys.slice(0, 6);
    series = chosen.map((key, index) => ({ key, label: key, color: PALETTE[index % PALETTE.length] }));
  }
  const seen = new Set();
  series = series.filter((s) => { if (seen.has(s.key)) return false; seen.add(s.key); return true; });
  if (!series.length) return null;

  const categoryAxis = nodes.find((n) => /^(XAxis|YAxis)$/.test(componentName(n)) && n.props?.type === "category")
    || nodes.find((n) => /^(XAxis|YAxis)$/.test(componentName(n)) && typeof n.props?.dataKey === "string");
  const preferred = pie?.props?.nameKey || categoryAxis?.props?.dataKey || "name";
  const candidateLabels = [preferred, "name", "label", "category", "product", "month", "date", "region", "agent", "deviceName", "status"];
  let labelKey = candidateLabels.find((key) => key && rows.some((row) => getField(row, key) !== undefined));
  if (!labelKey) labelKey = Object.keys(rows[0]).find((key) => rows.some((row) => typeof row[key] === "string" && row[key].trim()));
  const safeRows = rows.map((row, index) => ({
    ...row,
    __chartName: String((labelKey && getField(row, labelKey)) ?? `Item ${index + 1}`),
  }));
  if (!series.some((s) => safeRows.some((row) => numeric(getField(row, s.key)) !== null))) return null;
  return { rows: safeRows, series, labelKey, source: Array.isArray(providedData) ? "explicit" : "chart" };
}

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return <div className="rounded-xl border border-zinc-700 bg-black px-3 py-2 text-white shadow-2xl">
    <p className="mb-2 max-w-[260px] break-words text-xs font-black">{label}</p>
    {payload.map((entry, index) => <p key={index} className="text-xs font-bold" style={{ color: entry.color || PALETTE[index % PALETTE.length] }}>
      {entry.name}: {valueText(entry.value)}
    </p>)}
  </div>;
}

function HorizontalBars({ rows, series }) {
  const max = Math.max(1, ...rows.flatMap((row) => series.map((s) => Math.max(0, numeric(getField(row, s.key)) || 0))));
  return <div className="w-full space-y-3 py-1" role="img" aria-label="Horizontal bar chart with visible values">
    {rows.map((row, rowIndex) => <div key={`${row.__chartName}-${rowIndex}`} className="grid items-start gap-3" style={{ gridTemplateColumns: "minmax(110px,30%) minmax(0,1fr)" }}>
      <div className="break-words pt-1 text-right text-[11px] font-semibold leading-4 text-zinc-300">{row.__chartName}</div>
      <div className="min-w-0 space-y-1.5">
        {series.map((s, si) => {
          const value = numeric(getField(row, s.key)) || 0;
          const color = series.length === 1 ? PALETTE[rowIndex % PALETTE.length] : PALETTE[si % PALETTE.length];
          const width = Math.max(0, Math.min(100, value / max * 100));
          return <div key={s.key} className="flex min-w-0 items-center gap-2" title={`${row.__chartName} / ${s.label}: ${valueText(value)}`}>
            {series.length > 1 ? <span title={s.label} className="h-2 w-2 shrink-0 rounded-sm" style={{ backgroundColor: color }}/> : null}
            <div className="relative min-w-0 flex-1 border-b border-zinc-900">
              <div className="h-6 rounded-r-md" style={{ width: `${width}%`, minWidth: value > 0 ? 3 : 0, backgroundColor: color }}/>
              <span className="absolute top-1/2 -translate-y-1/2 whitespace-nowrap text-xs font-black tabular-nums text-white" style={{ left: `calc(${width}% + 8px)` }}>{valueText(value)}</span>
            </div>
            <div className="w-16 shrink-0" aria-hidden="true"/>
          </div>;
        })}
      </div>
    </div>)}
    {series.length > 1 ? <div className="flex flex-wrap gap-3 pl-2 text-[10px] text-zinc-300">
      {series.map((s, index) => <span key={s.key} className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-sm" style={{ backgroundColor: PALETTE[index % PALETTE.length] }}/>{s.label}</span>)}
    </div> : null}
  </div>;
}

export default function SelectedChart({ mode = "original", children, data: providedData, pieSeriesAsSlices = false }) {
  if (mode === "original") return children;
  const meta = chartData(children, providedData);
  if (!meta) {
    // This message is intentional: a configuration must never look saved while silently doing nothing.
    return <div className="flex h-full items-center justify-center rounded-xl border border-amber-500/20 bg-amber-500/5 px-4 text-center text-xs font-semibold text-amber-200">
      This chart's source values could not be read for the selected view. Choose Original in private Chart Settings.
    </div>;
  }
  const { rows, series } = meta;
  if (mode === "horizontal") return <HorizontalBars rows={rows} series={series}/>;

  if (mode === "pie" || mode === "donut") {
    // Distinct metrics must not be summed into one pie, e.g. counts vs percentages.
    if (series.length > 1 && !pieSeriesAsSlices) return <div className="flex h-full items-center justify-center px-5 text-center text-sm text-amber-200">Pie and Donut require one metric. Choose Horizontal, Vertical or Line for this chart.</div>;
    const s = series[0];
    const pieRows = series.length > 1 && pieSeriesAsSlices
      ? rows.flatMap(row => series.map(metric => ({
          ...row,
          __chartName: row.__chartName + " / " + metric.label,
          __chartValue: Math.max(0, numeric(getField(row, metric.key)) || 0),
        }))).filter(row => row.__chartValue > 0)
      : rows.map((row) => ({ ...row, __chartValue: Math.max(0, numeric(getField(row, s.key)) || 0) }));
    return <ResponsiveContainer width="100%" height="100%"><PieChart margin={{ top: 36, bottom: 36, left: 40, right: 85 }}>
      <RechartsPie data={pieRows} dataKey="__chartValue" nameKey="__chartName" cx="45%" cy="50%" innerRadius={mode === "donut" ? 58 : 0} outerRadius={103} labelLine label={({ name, value }) => value > 0 ? `${name}: ${valueText(value)}` : ""} isAnimationActive={false}>
        {pieRows.map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]}/>)}
      </RechartsPie><Tooltip content={<ChartTooltip/>}/>
    </PieChart></ResponsiveContainer>;
  }

  const graphRows = rows.map((row) => ({ ...row, ...Object.fromEntries(series.map((s) => [s.key, numeric(getField(row, s.key)) || 0])) }));
  if (mode === "line") return <ResponsiveContainer width="100%" height="100%"><LineChart data={graphRows} margin={{ top: 40, right: 35, left: 5, bottom: 48 }}>
    <CartesianGrid stroke="#27272a" strokeDasharray="4 4"/>
    <XAxis dataKey="__chartName" tick={{ fill: "#a1a1aa", fontSize: 10 }} angle={rows.length > 7 ? -20 : 0} textAnchor={rows.length > 7 ? "end" : "middle"} height={rows.length > 7 ? 70 : 35}/>
    <YAxis tick={{ fill: "#a1a1aa", fontSize: 11 }}/><Tooltip content={<ChartTooltip/>}/>{series.length > 1 && <Legend/>}
    {series.map((s, index) => <RechartsLine key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={PALETTE[index % PALETTE.length]} strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false}>
      <LabelList dataKey={s.key} position="top" fill="#ffffff" fontSize={10} fontWeight={800} formatter={valueText}/>
    </RechartsLine>)}
  </LineChart></ResponsiveContainer>;

  if (mode === "vertical") return <ResponsiveContainer width="100%" height="100%"><BarChart data={graphRows} margin={{ top: 40, right: 24, bottom: 45, left: 0 }} barCategoryGap="25%" barGap={2}>
    <CartesianGrid stroke="#27272a" strokeDasharray="4 4"/>
    <XAxis dataKey="__chartName" tick={{ fill: "#a1a1aa", fontSize: 10 }} interval={0} angle={rows.length > 7 ? -25 : 0} textAnchor={rows.length > 7 ? "end" : "middle"} height={rows.length > 7 ? 75 : 40}/>
    <YAxis allowDecimals={false} tick={{ fill: "#a1a1aa", fontSize: 11 }}/><Tooltip content={<ChartTooltip/>}/>{series.length > 1 && <Legend/>}
    {series.map((s, index) => <RechartsBar key={s.key} dataKey={s.key} name={s.label} fill={PALETTE[index % PALETTE.length]} radius={[5,5,0,0]} isAnimationActive={false}>
      {series.length === 1 && graphRows.map((_, rowIndex) => <Cell key={rowIndex} fill={PALETTE[rowIndex % PALETTE.length]}/>)}
      <LabelList dataKey={s.key} position="top" fill="#ffffff" fontSize={10} fontWeight={800} formatter={valueText}/>
    </RechartsBar>)}
  </BarChart></ResponsiveContainer>;

  return children;
}

// ATOMOS_CHART_DATA_WIRING_V2
// ATOMOS_SAT_AGENT_PIE_SERIES_V1
