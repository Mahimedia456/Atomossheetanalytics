import { Navigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import ModuleControlsPage from './ModuleControlsPage';
import ChartSettingsPage from './ChartSettingsPage';
import ValueSettingsPage from './ValueSettingsPage';
import ChartVisibilityPage from './ChartVisibilityPage';
import { Settings2, ShieldCheck, LayoutGrid, BarChart3, ListFilter, Eye } from 'lucide-react';

const TABS = [
  { key: 'modules', label: 'Modules', icon: LayoutGrid },
  { key: 'charts', label: 'Charts', icon: BarChart3 },
  { key: 'values', label: 'Values', icon: ListFilter },
  { key: 'visibility', label: 'Graph Visibility', icon: Eye },
];

export default function OwnerSettingsPage() {
  const { user } = useAuth();
  const [query, setQuery] = useSearchParams();
  const chosen = query.get('tab');
  const tab = TABS.some((item) => item.key === chosen) ? chosen : 'modules';
  if (user?.role !== 'owner') return <Navigate to="/no-access" replace />;

  return <div className="mx-auto max-w-6xl space-y-5 pb-12">
    <div className="rounded-[26px] border border-[#00dcc5]/30 bg-[#050505] p-5 sm:p-7">
      <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.2em] text-[#00dcc5]">
        <ShieldCheck size={18}/> Private owner access
      </div>
      <div className="mt-3 flex items-center gap-3">
        <Settings2 size={27} className="text-[#00dcc5]"/>
        <h1 className="text-2xl font-black text-white sm:text-3xl">Settings</h1>
      </div>
      <p className="mt-2 text-sm text-zinc-400">Configure modules, chart designs, Top 10 / 25 / 50 / All values, and individual chart visibility privately. Regular accounts only see the applied dashboard.</p>
      <div className="mt-6 flex flex-wrap gap-2" role="tablist" aria-label="Private settings sections">
        {TABS.map(({ key, label, icon: Icon }) => <button
          key={key} type="button" role="tab" aria-selected={tab === key}
          onClick={() => setQuery({ tab: key }, { replace: false })}
          className={`inline-flex min-w-[105px] items-center justify-center gap-2 rounded-xl border px-4 py-3 text-xs font-black transition ${tab === key ? 'border-[#00dcc5] bg-[#00dcc5] text-black' : 'border-zinc-800 bg-black text-zinc-300 hover:border-[#00dcc5]/60'}`}>
          <Icon size={16}/>{label}
        </button>)}
      </div>
    </div>
    <div role="tabpanel" aria-label={TABS.find(item=>item.key===tab)?.label}>
      {tab === 'modules' ? <ModuleControlsPage/> : null}
      {tab === 'charts' ? <ChartSettingsPage/> : null}
      {tab === 'values' ? <ValueSettingsPage/> : null}
      {tab === 'visibility' ? <ChartVisibilityPage/> : null}
    </div>
  </div>;
}

// ATOMOS_OWNER_SETTINGS_3TABS_V1

// ATOMOS_GRAPH_VISIBILITY_V1
