import { useTableSort, SortHeader, TicketLink } from "../../../components/TableTools";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bar, BarChart, CartesianGrid, Cell, LabelList, Line, LineChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { CalendarDays, Lightbulb, RefreshCcw, RotateCcw } from "lucide-react";
import ChartCard from "../../../components/ChartCard";
import MetricCard from "../../../components/MetricCard";
import ReportHeader from "../../../components/ReportHeader";
import { fetchFeatureRequests, syncFeatureRequests } from "../../../services/featureRequestsApi";

const initialFilters = { dateFrom: "", dateTo: "", product: "" };
const PRIORITY_COLOR = {
  High: "#ef4444",
  Medium: "#f59e0b",
  Low: "#22c55e",
  "Not specified": "#71717a",
};

const dateLabel = (value) => {
  if (!value) return "No date";
  const [year, month] = String(value).split("-");
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, 1));
  return Number.isNaN(date.getTime())
    ? String(value)
    : date.toLocaleDateString("en-GB", { timeZone: "UTC", month: "short", year: "numeric" });
};

function EmptyChart({ message = "No feature requests in the selected dates." }) {
  return (
    <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-zinc-800 bg-black/40 p-5 text-center text-xs font-bold text-zinc-500">
      {message}
    </div>
  );
}

function TooltipCard({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-zinc-700 bg-black px-4 py-3 text-xs shadow-xl">
      <p className="font-black text-white">{label || payload[0]?.name || "Requests"}</p>
      <p className="mt-1 font-bold text-[#00dcc5]">Requests: {payload[0]?.value ?? 0}</p>
    </div>
  );
}

function DateField({ label, name, value, onChange }) {
  return (
    <label className="block min-w-0 space-y-2">
      <span className="text-[11px] font-black uppercase tracking-[0.14em] text-zinc-500">{label}</span>
      <input
        name={name}
        type="date"
        value={value}
        onChange={onChange}
        className="input min-h-[46px] w-full [color-scheme:dark]"
      />
    </label>
  );
}

export default function FeatureRequestsPage() {
  const [filters, setFilters] = useState(initialFilters);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState("");

  const filterKey = `${filters.dateFrom}|${filters.dateTo}|${filters.product}`;
  const loadReport = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchFeatureRequests({
        dateFrom: filters.dateFrom,
        dateTo: filters.dateTo,
        product: filters.product,
        limit: 8000,
      });
      setReport(data);
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || "Feature Requests could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, [filterKey]);

  useEffect(() => { loadReport(); }, [loadReport]);

  async function handleSync() {
    setSyncing(true);
    setError("");
    try {
      await syncFeatureRequests();
      await loadReport();
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || "Feature Requests sync failed.");
    } finally {
      setSyncing(false);
    }
  }

  const analytics = report?.analytics || {};
  const rows = report?.rows || [];
  const byMonth = useMemo(
    () => (analytics.byMonth || []).map((item) => ({ ...item, label: dateLabel(item.name) })),
    [analytics.byMonth],
  );
  const byPriority = useMemo(
    () => (analytics.byPriority || []).map((item) => ({ ...item, fill: PRIORITY_COLOR[item.name] || "#00dcc5" })),
    [analytics.byPriority],
  );
  const byProduct = (analytics.byProduct || []).slice(0, 12);
  const productOptions = report?.filters?.products || [];

  const sorting = useTableSort(rows, {});

  return (
    <main className="mx-auto w-full max-w-[1800px] space-y-6 px-4 py-6 sm:px-6">
      <ReportHeader
        title="Feature Requests"
        subtitle="Dedicated ticket feature-request reporting from the Feature Request Summary with priority column."
        syncedAt={report?.syncedAt}
      />

      <section className="dashboard-card p-5 no-print" data-pdf-skip="true">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-black uppercase tracking-[0.15em] text-[#00dcc5]">Feature Request Filters</p>
            <h2 className="mt-1 text-xl font-black text-white">Filter requests by date and product</h2>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setFilters(initialFilters)} className="inline-flex items-center gap-2 rounded-full border border-zinc-700 px-4 py-2 text-xs font-black text-zinc-200 hover:border-[#00dcc5]">
              <RotateCcw size={14} /> Reset
            </button>
            <button type="button" onClick={handleSync} disabled={syncing || loading} className="inline-flex items-center gap-2 rounded-full bg-[#00dcc5] px-4 py-2 text-xs font-black text-black disabled:opacity-50">
              <RefreshCcw size={14} className={syncing ? "animate-spin" : ""} /> {syncing ? "Syncing..." : "Sync"}
            </button>
          </div>
        </div>
        <div className="mt-5 grid gap-4 sm:grid-cols-3">
          <DateField label="Date from" name="dateFrom" value={filters.dateFrom} onChange={(event) => setFilters((s) => ({ ...s, dateFrom: event.target.value }))} />
          <DateField label="Date to" name="dateTo" value={filters.dateTo} onChange={(event) => setFilters((s) => ({ ...s, dateTo: event.target.value }))} />
          {/* ATOMOS_RUSH_FEATURE_FILTERS_V1: product dropdown */}
          <label className="block min-w-0 space-y-2">
            <span className="text-[11px] font-black uppercase tracking-[0.14em] text-zinc-500">Product</span>
            <select
              aria-label="Feature Request Product"
              className="input min-h-[46px] w-full [color-scheme:dark]"
              value={filters.product}
              onChange={(event) => setFilters((current) => ({ ...current, product: event.target.value }))}
            >
              <option value="">All Products</option>
              {productOptions.map((product) => (
                <option key={product} value={product}>{product}</option>
              ))}
            </select>
          </label>
        </div>
        {filters.dateFrom && filters.dateTo && filters.dateFrom > filters.dateTo ? (
          <p className="mt-3 text-sm font-bold text-amber-300">The starting date is after the ending date.</p>
        ) : null}
      </section>

      {error ? (
        <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 px-5 py-4 text-sm text-red-200">{error}</div>
      ) : null}
      {loading ? (
        <div className="rounded-2xl border border-zinc-800 bg-black p-8 text-center text-sm font-semibold text-zinc-400">Loading feature requests...</div>
      ) : null}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" data-pdf-section="true">
        <MetricCard label="Feature requests" value={(report?.total || 0).toLocaleString()} hint="Ticket rows with nonempty request summary" />
        <MetricCard label="High priority" value={(analytics.highPriority || 0).toLocaleString()} hint="Explicitly marked High Priority" />
        <MetricCard label="Not specified" value={(analytics.priorityUnspecified || 0).toLocaleString()} hint="Priority not stated in source" />
        <MetricCard label="Months covered" value={(analytics.byMonth || []).length} hint="Within selected date range" />
      </section>

      <section className="grid min-w-0 gap-5 xl:grid-cols-2" data-pdf-section="true">
        <ChartCard title="Feature Requests by Month" subtitle="Actual dated requests, sorted chronologically" showLimit={false} height={340}>
          {byMonth.length ? (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={byMonth} margin={{ top: 30, right: 38, left: 0, bottom: 20 }}>
                <CartesianGrid stroke="#27272a" strokeDasharray="4 4" />
                <XAxis dataKey="label" tick={{ fill: "#a1a1aa", fontSize: 10 }} interval="preserveStartEnd" />
                <YAxis allowDecimals={false} tick={{ fill: "#a1a1aa", fontSize: 11 }} />
                <Tooltip content={<TooltipCard />} />
                <Line dataKey="value" name="Requests" type="monotone" stroke="#00dcc5" strokeWidth={3} dot={{ r: 4 }} activeDot={{ r: 6 }}>
                  <LabelList dataKey="value" position="top" fill="#ffffff" fontWeight={800} fontSize={11} />
                </Line>
              </LineChart>
            </ResponsiveContainer>
          ) : <EmptyChart />}
        </ChartCard>

        <ChartCard title="Feature Requests by Priority" subtitle="Only explicitly stated priority is classified" showLimit={false} height={340}>
          {byPriority.length ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byPriority} layout="vertical" margin={{ top: 10, right: 57, left: 25, bottom: 10 }}>
                <CartesianGrid stroke="#27272a" strokeDasharray="4 4" horizontal={false} />
                <XAxis type="number" allowDecimals={false} tick={{ fill: "#a1a1aa", fontSize: 11 }} />
                <YAxis dataKey="name" type="category" width={103} tick={{ fill: "#a1a1aa", fontSize: 11 }} />
                <Tooltip content={<TooltipCard />} />
                <Bar dataKey="value" name="Requests" radius={[0, 6, 6, 0]}>
                  {byPriority.map((item) => <Cell key={item.name} fill={item.fill} />)}
                  <LabelList dataKey="value" position="right" fill="#ffffff" fontWeight={900} fontSize={12} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : <EmptyChart />}
        </ChartCard>
      </section>

      <section data-pdf-section="true">
        <ChartCard title="Top Products with Feature Requests" subtitle="Products mentioned in the ticket rows" showLimit={false} height={Math.max(280, byProduct.length * 40 + 75)}>
          {byProduct.length ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byProduct} layout="vertical" margin={{ top: 10, right: 58, left: 20, bottom: 10 }}>
                <CartesianGrid stroke="#27272a" strokeDasharray="4 4" horizontal={false} />
                <XAxis type="number" allowDecimals={false} tick={{ fill: "#a1a1aa", fontSize: 11 }} />
                <YAxis dataKey="name" type="category" width={200} tick={{ fill: "#a1a1aa", fontSize: 10 }} />
                <Tooltip content={<TooltipCard />} />
                <Bar dataKey="value" fill="#00dcc5" radius={[0, 6, 6, 0]}>
                  <LabelList dataKey="value" position="right" fill="#ffffff" fontWeight={900} fontSize={11} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : <EmptyChart />}
        </ChartCard>
      </section>

      <section className="dashboard-card overflow-hidden" data-pdf-table="true" data-pdf-skip="true">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 p-5">
          <div>
            <h3 className="text-lg font-black text-white">Feature Request Records</h3>
            <p className="mt-1 text-xs text-zinc-500">{report?.total || 0} matching requests. {report?.rowsLimited ? "Showing first 8000 records." : ""}</p>
          </div>
          <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#00dcc5]"><CalendarDays size={15} /> Date-wise results</span>
        </div>
        <div className="max-h-[720px] overflow-auto">
          <table className="soft-table min-w-[980px]">
            <thead><tr><SortHeader field="date" sorting={sorting}>Date</SortHeader><SortHeader field="ticketNumber" sorting={sorting}>Ticket</SortHeader><SortHeader field="summary" sorting={sorting}>Summary</SortHeader><SortHeader field="priority" sorting={sorting}>Priority</SortHeader><SortHeader field="product" sorting={sorting}>Product</SortHeader><SortHeader field="region" sorting={sorting}>Region</SortHeader><SortHeader field="tse" sorting={sorting}>TSE</SortHeader></tr></thead>
            <tbody>
              {sorting.sortedRows.map((row, index) => (
                <tr key={`${row.ticketNumber}-${row.date}-${index}`}>
                  <td>{row.date || "-"}</td>
                  <td className="font-black text-[#00dcc5]"><TicketLink value={row.ticketNumber} /></td>
                  <td className="max-w-[480px] whitespace-normal font-semibold text-white">{row.summary}</td>
                  <td>
                    <span className="rounded-full border px-3 py-1 text-xs font-black" style={{ borderColor: PRIORITY_COLOR[row.priority] || "#71717a", color: PRIORITY_COLOR[row.priority] || "#a1a1aa" }}>
                      {row.priority}
                    </span>
                  </td>
                  <td>{row.product || "-"}</td><td>{row.region || "-"}</td><td>{row.tse || "-"}</td>
                </tr>
              ))}
              {!rows.length && <tr><td colSpan={7} className="p-6 text-center text-zinc-500"><Lightbulb className="mx-auto mb-2" size={22} /> No feature requests found for these dates.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
