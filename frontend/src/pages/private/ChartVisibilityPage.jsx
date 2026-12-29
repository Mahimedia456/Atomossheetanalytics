import { useMemo, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { Eye, EyeOff, Loader2, RefreshCcw, Search } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useChartSettings } from '../../context/ChartSettingsContext';
import { REPORT_CHARTS, chartKey } from '../../services/chartSettingsCatalog';

// Charts deliberately commented out in their report source are not runtime cards,
// so they must not have a misleading ON switch in the owner settings page.
const INACTIVE_CHART_KEYS = new Set(['satisfaction::Date-wise Satisfaction']);
const ACTIVE_REPORTS = REPORT_CHARTS.map((report) => ({
  ...report,
  titles: report.titles.filter((title) => !INACTIVE_CHART_KEYS.has(chartKey(report.id, title))),
}));

export default function ChartVisibilityPage() {
  const { user } = useAuth();
  const {
    visibility, visibilityReady, visibilityError, loading, refresh, updateVisibility,
  } = useChartSettings();
  const [search, setSearch] = useState('');
  const [pending, setPending] = useState('');
  const [message, setMessage] = useState('');
  const [localError, setLocalError] = useState('');

  const reports = useMemo(() => {
    const term = search.trim().toLowerCase();
    return ACTIVE_REPORTS.map((report) => {
      const titles = report.titles.filter((title) =>
        !term || report.label.toLowerCase().includes(term) || title.toLowerCase().includes(term));
      return { ...report, titles };
    }).filter((report) => report.titles.length);
  }, [search]);

  // Owner-only: normal users receive the visibility choices through the shared
  // authenticated read endpoint but cannot see or open this settings page.
  if (user?.role !== 'owner') return <Navigate to="/no-access" replace />;

  async function toggle(key, currentlyVisible) {
    if (pending || !visibilityReady) return;
    setPending(key);
    setMessage('');
    setLocalError('');
    try {
      await updateVisibility(key, !currentlyVisible);
      setMessage(`Graph ${currentlyVisible ? 'hidden' : 'shown'} successfully. Dashboards update on refresh or within 15 seconds.`);
    } catch (error) {
      setLocalError(error?.response?.data?.message || error?.message || 'Unable to save graph visibility.');
    } finally {
      setPending('');
    }
  }

  const total = ACTIVE_REPORTS.reduce((count, report) => count + report.titles.length, 0);
  const hidden = ACTIVE_REPORTS.reduce((count, report) => count + report.titles.filter((title) =>
    visibility[chartKey(report.id, title)] === false).length, 0);

  return <section className="mx-auto max-w-5xl space-y-5 pb-12">
    <div className="rounded-[26px] border border-[#00dcc5]/30 bg-[#050505] p-5 sm:p-6">
      <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.18em] text-[#00dcc5]">
        <Eye size={18}/> Private graph visibility
      </div>
      <h2 className="mt-3 text-xl font-black text-white">Show or Hide Any Chart</h2>
      <p className="mt-2 text-sm leading-6 text-zinc-400">
        Switch individual charts ON or OFF across every report. Hidden charts are removed from
        the report screen and PDF export for every account. Filters, tables, and source data remain unchanged.
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <span className="rounded-full border border-zinc-800 bg-black px-3 py-1.5 text-xs font-bold text-white">
          {total - hidden} visible / {total} active charts
        </span>
        <span className="rounded-full border border-zinc-800 bg-black px-3 py-1.5 text-xs font-bold text-zinc-400">{hidden} hidden</span>
        <span className={`text-xs font-bold ${visibilityReady ? 'text-emerald-400' : 'text-amber-400'}`}>
          {visibilityReady ? 'Persistent ON/OFF controls ready' : 'Redis storage connection required'}
        </span>
        <button type="button" onClick={refresh} disabled={loading || Boolean(pending)}
          className="ml-auto inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-black px-3 py-2 text-xs font-black text-white disabled:opacity-50">
          <RefreshCcw size={14} className={loading ? 'animate-spin' : ''}/> Refresh
        </button>
      </div>
      <label className="mt-5 flex items-center gap-3 rounded-xl border border-zinc-800 bg-black px-4 py-3 text-zinc-500">
        <Search size={17}/>
        <input type="search" value={search} onChange={(event) => setSearch(event.target.value)}
          placeholder="Search reports or chart names"
          className="min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-zinc-600"/>
      </label>
    </div>

    {!visibilityReady && !loading ? <p role="alert" className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">
      Redis persistence is unavailable. The switches are disabled until Upstash Redis REST credentials are configured in the backend environment.
    </p> : null}
    {visibilityError ? <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">{visibilityError}</p> : null}
    {localError ? <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">{localError}</p> : null}
    {message ? <p role="status" className="rounded-xl border border-zinc-700 bg-black p-4 text-xs font-semibold text-emerald-300">{message}</p> : null}

    {reports.map((report) => {
      const shown = report.titles.filter((title) => visibility[chartKey(report.id, title)] !== false).length;
      return <div key={report.id} className="overflow-hidden rounded-2xl border border-zinc-800 bg-[#050505]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 px-5 py-4">
          <h3 className="text-base font-black text-[#00dcc5]">{report.label}</h3>
          <span className="text-xs font-bold text-zinc-500">{shown} of {report.titles.length} visible</span>
        </div>
        {report.titles.map((title) => {
          const key = chartKey(report.id, title);
          const enabled = visibility[key] !== false;
          return <div key={key} className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-900 px-5 py-3.5 last:border-b-0">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              {enabled ? <Eye size={17} className="shrink-0 text-[#00dcc5]"/> : <EyeOff size={17} className="shrink-0 text-zinc-500"/>}
              <span className={`break-words text-sm font-semibold ${enabled ? 'text-white' : 'text-zinc-500'}`}>{title}</span>
            </div>
            <button type="button" role="switch" aria-checked={enabled} aria-label={`${enabled ? 'Hide' : 'Show'} ${title}`}
              disabled={!visibilityReady || loading || Boolean(pending)} onClick={() => toggle(key, enabled)}
              className={`inline-flex min-w-[115px] shrink-0 items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-black transition disabled:cursor-not-allowed disabled:opacity-50 ${enabled ? 'border-[#00dcc5]/40 bg-[#00dcc5]/10 text-[#00dcc5]' : 'border-zinc-700 bg-black text-zinc-400'}`}>
              <span className={`relative inline-block h-5 w-9 shrink-0 rounded-full ${enabled ? 'bg-[#00dcc5]' : 'bg-zinc-700'}`}>
                {pending === key ? <Loader2 size={14} className="absolute left-[11px] top-[3px] animate-spin text-black"/>
                  : <span className={`absolute top-[2px] h-4 w-4 rounded-full bg-white transition-transform ${enabled ? 'translate-x-[18px]' : 'translate-x-[2px]'}`}/>}
              </span>
              {pending === key ? 'Saving' : enabled ? 'ON' : 'OFF'}
            </button>
          </div>;
        })}
      </div>;
    })}
    {!reports.length ? <p className="rounded-xl border border-zinc-800 bg-black p-6 text-center text-sm text-zinc-400">No charts match your search.</p> : null}
  </section>;
}
