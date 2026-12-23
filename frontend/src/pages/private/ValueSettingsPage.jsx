import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { Loader2, RefreshCcw, ListFilter } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useChartSettings } from '../../context/ChartSettingsContext';
import { REPORT_CHARTS, chartKey } from '../../services/chartSettingsCatalog';

const OPTIONS = [
  ['default', 'Page Default'],
  ['10', 'Top 10'],
  ['25', 'Top 25'],
  ['50', 'Top 50'],
  ['all', 'All Values'],
];

export default function ValueSettingsPage() {
  const { user } = useAuth();
  const { values, valuesReady, valuesError, loading, refresh, updateValue } = useChartSettings();
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  if (user?.role !== 'owner') return <Navigate to="/no-access" replace/>;

  async function change(key, limit) {
    setBusy(key);
    setMessage('');
    try {
      await updateValue(key, limit);
      setMessage('Saved. All signed-in dashboards receive the new limit on refresh or within 15 seconds.');
    } catch (err) {
      setMessage(err?.response?.data?.message || err?.message || 'Could not save value limit.');
    } finally { setBusy(''); }
  }

  return <section className="mx-auto max-w-5xl space-y-5 pb-12">
    <div className="rounded-2xl border border-[#00dcc5]/30 bg-[#050505] p-5 sm:p-6">
      <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.18em] text-[#00dcc5]"><ListFilter size={17}/> Chart Values</div>
      <h2 className="mt-3 text-xl font-black text-white">Top 10 / 25 / 50 / All Controls</h2>
      <p className="mt-2 text-sm leading-6 text-zinc-400">Set limits for every report chart individually. A chosen limit replaces the public Top selector on that chart. Page Default restores its existing selector and behavior.</p>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <span className={`text-xs font-bold ${valuesReady ? 'text-emerald-400' : 'text-amber-400'}`}>{valuesReady ? 'Persistent value controls ready' : 'Persistent value controls unavailable'}</span>
        <button type="button" onClick={refresh} className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-black px-3 py-2 text-xs font-black text-white"><RefreshCcw size={14}/>Refresh</button>
      </div>
    </div>
    {valuesError ? <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-sm font-bold text-red-200">{valuesError}</div> : null}
    {message ? <div className="rounded-xl border border-zinc-700 p-3 text-xs text-zinc-200">{message}</div> : null}
    {REPORT_CHARTS.map((report) => <div key={report.id} className="overflow-hidden rounded-2xl border border-zinc-800 bg-[#050505]">
      <h3 className="border-b border-zinc-800 px-5 py-4 text-base font-black text-[#00dcc5]">{report.label}</h3>
      {report.titles.map((title) => {
        const key = chartKey(report.id, title);
        const selected = values[key] || 'default';
        return <div key={key} className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-900 px-5 py-3 last:border-0">
          <div className="min-w-0 flex-1"><p className="text-sm font-semibold text-white">{title}</p><p className="mt-1 text-[11px] text-zinc-500">{selected === 'default' ? 'Original page value selection' : selected === 'all' ? 'Showing all available values' : `Showing up to ${selected} values`}</p></div>
          <div className="flex items-center gap-2">{busy === key ? <Loader2 size={15} className="animate-spin text-[#00dcc5]"/> : null}
            <select aria-label={`Values for ${title}`} value={selected} disabled={!valuesReady || loading || Boolean(busy)}
              onChange={(event) => change(key, event.target.value)}
              className="w-[166px] rounded-xl border border-zinc-700 bg-black px-3 py-2.5 text-sm font-bold text-white outline-none focus:border-[#00dcc5]">
              {OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </div>
        </div>;
      })}
    </div>)}
  </section>;
}

// ATOMOS_OWNER_SETTINGS_3TABS_V1
