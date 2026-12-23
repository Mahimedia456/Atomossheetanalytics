import {useState} from 'react';
import {Navigate,Link} from 'react-router-dom';
import {RefreshCcw,BarChart3,Loader2} from 'lucide-react';
import {useAuth} from '../../context/AuthContext';
import {useModuleControls} from '../../context/ModuleControlsContext';
import {useChartSettings} from '../../context/ChartSettingsContext';
import {safeLandingPath} from '../../services/moduleControlsApi';
import {REPORT_CHARTS,CHART_OPTIONS,chartKey} from '../../services/chartSettingsCatalog';
export default function ChartSettingsPage(){
 const {user}=useAuth(); const {modules}=useModuleControls();
 const {charts,storageReady,error,loading,refresh,update}=useChartSettings();
 const [busy,setBusy]=useState(''); const [message,setMessage]=useState('');
 if(user?.role!=='owner')return <Navigate to={safeLandingPath(modules,user)} replace/>;
 async function change(key,type){setBusy(key);setMessage('');try{await update(key,type);setMessage('Chart display updated. Report users will receive changes automatically.')}catch(e){setMessage(e?.response?.data?.message||e?.message||'Failed to save.')}finally{setBusy('')}}
 return <section className="mx-auto max-w-5xl space-y-5 pb-12">
  <div className="rounded-[26px] border border-[#00dcc5]/30 bg-[#050505] p-6">
   <div className="flex items-center gap-2 text-[#00dcc5] text-xs font-black tracking-[0.2em] uppercase"><BarChart3 size={18}/> Private owner access</div>
   <h1 className="mt-3 text-3xl font-black text-white">Chart Settings</h1>
   <p className="mt-2 text-sm text-zinc-400">Choose graph style individually for each report section. Only the owner can edit these settings. Clients see the graph, not these controls.</p>
   <div className="mt-4 flex flex-wrap items-center justify-between gap-2"><span className={storageReady?'text-emerald-400 text-xs font-bold':'text-amber-400 text-xs font-bold'}>{storageReady?'Persistent chart controls ready':'Chart storage unavailable'}</span><button type="button" onClick={refresh} className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 px-3 py-2 text-xs text-white"><RefreshCcw size={13}/> Refresh</button></div>
   <div className="mt-3 flex gap-3"><Link className="text-sm font-bold text-[#00dcc5] underline" to="/private/modules">Module Control</Link></div>
  </div>
  {error&&<p className="rounded-xl border border-red-500/40 p-3 text-red-200 text-sm">{error}</p>}
  {message&&<p className="rounded-xl border border-zinc-700 p-3 text-zinc-200 text-sm">{message}</p>}
  {REPORT_CHARTS.map(report=><div key={report.id} className="overflow-hidden rounded-2xl border border-zinc-800 bg-[#050505]">
   <h2 className="border-b border-zinc-800 px-5 py-4 text-base font-black text-[#00dcc5]">{report.label}</h2>
   {report.titles.map(title=>{const key=chartKey(report.id,title);const val=charts[key]||'original';return <div key={key} className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-900 px-5 py-3 last:border-0"><span className="min-w-0 flex-1 text-sm font-semibold text-white">{title}</span><div className="flex items-center gap-2">{busy===key&&<Loader2 size={14} className="animate-spin text-[#00dcc5]"/>}<select aria-label={'Chart type for '+title} value={val} disabled={!storageReady||loading||Boolean(busy)} onChange={e=>change(key,e.target.value)} className="min-w-[180px] max-w-full rounded-xl border border-zinc-700 bg-black px-3 py-2 text-sm font-bold text-white outline-none focus:border-[#00dcc5]">{CHART_OPTIONS.map(([v,label])=><option key={v} value={v}>{label}</option>)}</select></div></div>})}
  </div>)}
  <p className="text-xs text-zinc-500">Charts with multiple numeric series retain all available series in bar and line modes. Pie and donut views are available when a chart has a single numeric series. Original restores existing report visualization.</p>
 </section>;
}
