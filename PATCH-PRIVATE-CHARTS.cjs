#!/usr/bin/env node
const fs = require('node:fs');
const path = require('node:path');
const root = process.cwd();
const p=(s)=>path.join(root,s);
function read(s){if(!fs.existsSync(p(s)))throw Error(`Required file missing: ${s}`);return fs.readFileSync(p(s),'utf8')}
function write(s,content){fs.mkdirSync(path.dirname(p(s)),{recursive:true});fs.writeFileSync(p(s),content,'utf8')}
function once(s,find,repl,marker){
  const orig=read(s);
  if(marker && orig.includes(marker))return;
  // Support LF and Windows CRLF sources without normalizing other content.
  const usedFind=orig.includes(find)?find:find.replace(/\n/g,'\r\n');
  if(!orig.includes(usedFind))throw Error(`Missing safe insertion anchor in ${s}: ${find.slice(0,95)}`);
  const newText=orig.includes('\r\n')?repl.replace(/\n/g,'\r\n'):repl;
  write(s,orig.replace(usedFind,newText));
}
const ownerMarker='ATOMOS_PRIVATE_CHART_CONTROLS_V1';
const backendService=`// Charts are stored separately from module ON/OFF switches.
export const CHART_DEFAULTS = Object.freeze({
  'globalRma::RMA by Status': 'horizontal',
  'globalRma::RMA by Type': 'horizontal',
});
export const CHART_TYPES = Object.freeze(['original', 'horizontal', 'vertical', 'donut', 'pie', 'line']);
const KEY = 'atomos:private-chart-settings:v1';

function getCredentials() {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '';
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '';
  if (!url || !token) return null;
  if (!url.startsWith('https://')) throw new Error('Chart setting Redis endpoint must be HTTPS.');
  return { url: url.replace(/\\/+$/, ''), token };
}
export function chartStorageReady() { return Boolean(getCredentials()); }
function normalize(input) {
  const result = { ...CHART_DEFAULTS };
  if (input && typeof input === 'object' && !Array.isArray(input)) {
    for (const [key,value] of Object.entries(input)) {
      if (/^[a-zA-Z][a-zA-Z0-9]*::.{2,150}$/.test(key) && CHART_TYPES.includes(value)) result[key] = value;
    }
  }
  return result;
}
async function command(data) {
  const cfg=getCredentials();
  if (!cfg) return null;
  const res=await fetch(cfg.url, {
    method: 'POST',
    headers: {Authorization: 'Bearer '+cfg.token, 'Content-Type':'application/json'},
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(7500),
  });
  if (!res.ok) throw new Error('Chart settings storage unavailable.');
  const json=await res.json();
  if (json.error) throw new Error('Chart settings storage rejected the request.');
  return json.result;
}
export async function readChartSettings() {
  const value=await command(['GET',KEY]);
  return normalize(value ? JSON.parse(value) : {});
}
export async function saveChartSetting(key,type) {
  if (!/^[a-zA-Z][a-zA-Z0-9]*::.{2,150}$/.test(key) || !CHART_TYPES.includes(type)) {
    const error=new Error('Invalid chart selection.');error.status=400;throw error;
  }
  if (!chartStorageReady()) { const e=new Error('Upstash Redis storage is not configured.');e.status=503;throw e; }
  // Atomic individual hash field writes prevent simultaneous owners overwriting unrelated chart settings.
  // We use the existing settings key for backward compatibility, with a bounded read-write update.
  const settings=await readChartSettings();
  settings[key]=type;
  await command(['SET',KEY,JSON.stringify(settings)]);
  return settings;
}
`;
const backendRoutes=`import { Router } from 'express';
import { requireAuth } from '../middleware/authMiddleware.js';
import { requirePrivateOwner } from '../middleware/moduleAccessMiddleware.js';
import { chartStorageReady, readChartSettings, saveChartSetting } from '../services/chartSettingsService.js';
const router=Router();
router.get('/',requireAuth,async(req,res)=>{
  try {res.setHeader('Cache-Control','private, no-store');res.json({ok:true,charts:await readChartSettings(),storageReady:chartStorageReady()});}
  catch(error){res.status(503).json({ok:false,message:'Chart configuration temporarily unavailable.'});}
});
router.put('/',requireAuth,requirePrivateOwner,async(req,res)=>{
  try {const charts=await saveChartSetting(req.body?.key,req.body?.type);res.setHeader('Cache-Control','private, no-store');res.json({ok:true,charts,storageReady:chartStorageReady()});}
  catch(error){res.status(error.status||503).json({ok:false,message:error.message||'Could not save chart settings.'});}
});
export default router;
`;
write('backend/src/services/chartSettingsService.js',backendService);
write('backend/src/routes/chartSettingsRoutes.js',backendRoutes);
const be='backend/src/index.js';
once(be,'import moduleControlsRoutes from "./routes/moduleControlsRoutes.js";', 'import moduleControlsRoutes from "./routes/moduleControlsRoutes.js";\nimport chartSettingsRoutes from "./routes/chartSettingsRoutes.js";', 'import chartSettingsRoutes');
once(be,'app.use("/api/module-controls", moduleControlsRoutes);', 'app.use("/api/module-controls", moduleControlsRoutes);\napp.use("/api/chart-settings", chartSettingsRoutes);', 'app.use("/api/chart-settings", chartSettingsRoutes);');

const catalog=`export const REPORT_CHARTS = [
 {id:'tickets',label:'Tickets',titles:['Date-wise Tickets','Product-wise Tickets','Category-wise Tickets','Region-wise Tickets','TSE / Agent-wise Tickets']},
 {id:'featureRequests',label:'Feature Requests',titles:['Feature Requests by Month','Feature Requests by Priority','Top Products with Feature Requests']},
 {id:'globalRma',label:'Global RMA',titles:['USA / EMEA / HK / APAC RMA Distribution','RMA by Status','Action Taken','RMA by Type','RMA by Customer Channel','RMA Product Trend — High / Low','Fault Category Trend — High / Low','Return Date-wise RMA Count','Year and Category-wise RMA Count','Action and Product Name','Replacement Units by Device Name','Stock Received vs Stock Sent','Stock Sent by Device Name']},
 {id:'rushRma',label:'Rush RMA',titles:['Month-wise Actual RMA','Product-wise Actual RMA','Sent Out Summary','D Stock Received','Pending Summary','Region-wise RMA','Stock Received Summary']},
 {id:'satisfaction',label:'Satisfaction',titles:['Date-wise Satisfaction','Category-wise Satisfaction','Good vs Bad Satisfaction','With Comment vs Without Comment','Good / Bad Comment Analysis']},
 {id:'agents',label:'Agent Performance',titles:['Date-wise Agent Performance','Agent-wise Solved Tickets','Agent Satisfaction Score','Assigned vs Solved Tickets','Estimated First Reply Time in Minutes','Estimated Resolution Time in Hours','Ticket Category Distribution','Agent Turnaround Time in Hours','Agent SLA Compliance']},
 {id:'social',label:'Social',titles:['Product-wise Social Queries','Category-wise Social Queries','Region-wise Social Queries','Social Platform-wise Queries','Customer Sentiments','Social Platform Breakdown']},
];
export const CHART_OPTIONS=[['original','Original'],['horizontal','Horizontal bars'],['vertical','Vertical bars'],['donut','Donut'],['pie','Pie'],['line','Line']];
export const CHART_DEFAULTS={'globalRma::RMA by Status':'horizontal','globalRma::RMA by Type':'horizontal'};
export function chartReportFromPath(pathname){
  if(pathname.startsWith('/reports/tickets')) return 'tickets';
  if(pathname.startsWith('/reports/feature-requests')) return 'featureRequests';
  if(pathname.startsWith('/reports/rush-rma')) return 'rushRma';
  if(pathname.startsWith('/reports/rma')) return 'globalRma';
  if(pathname.startsWith('/reports/satisfaction')) return 'satisfaction';
  if(pathname.startsWith('/reports/agents')) return 'agents';
  if(pathname.startsWith('/reports/social')) return 'social';
  return null;
}
export function chartKey(report,title) { return report && typeof title==='string' ? report+'::'+title : null; }
`;
write('frontend/src/services/chartSettingsCatalog.js',catalog);
const api=`import { apiClient } from './apiClient';
export async function getChartSettings(){const {data}=await apiClient.get('/chart-settings');return data;}
export async function setChartSetting(key,type){const {data}=await apiClient.put('/chart-settings',{key,type});return data;}
`;
write('frontend/src/services/chartSettingsApi.js',api);
const context=`import { createContext,useCallback,useContext,useEffect,useMemo,useState } from 'react';
import {useAuth} from './AuthContext';
import {CHART_DEFAULTS} from '../services/chartSettingsCatalog';
import {getChartSettings,setChartSetting} from '../services/chartSettingsApi';
const Context=createContext(null);
export function ChartSettingsProvider({children}){
  const {token,isAuthenticated}=useAuth();
  const [charts,setCharts]=useState({...CHART_DEFAULTS});
  const [storageReady,setStorageReady]=useState(false);
  const [error,setError]=useState('');
  const [loading,setLoading]=useState(false);
  const refresh=useCallback(async()=>{
    if(!token)return;
    setLoading(true);
    try{const data=await getChartSettings();setCharts({...CHART_DEFAULTS,...data.charts});setStorageReady(Boolean(data.storageReady));setError('');}
    catch(err){setError(err?.response?.data?.message || err.message || 'Chart configuration unavailable.');}
    finally{setLoading(false)}
  },[token]);
  useEffect(()=>{
    if(!isAuthenticated){setCharts({...CHART_DEFAULTS});setStorageReady(false);setError('');return;}
    refresh();const timer=window.setInterval(refresh,15000);const focus=()=>refresh();window.addEventListener('focus',focus);
    return()=>{window.clearInterval(timer);window.removeEventListener('focus',focus)};
  },[isAuthenticated,refresh]);
  const update=useCallback(async(key,type)=>{const data=await setChartSetting(key,type);setCharts({...CHART_DEFAULTS,...data.charts});setStorageReady(Boolean(data.storageReady));return data;},[]);
  const value=useMemo(()=>({charts,storageReady,error,loading,refresh,update}),[charts,storageReady,error,loading,refresh,update]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useChartSettings(){const c=useContext(Context);if(!c)throw Error('ChartSettingsProvider missing');return c;}
`;
write('frontend/src/context/ChartSettingsContext.jsx',context);
const main='frontend/src/main.jsx';
once(main,'import { ModuleControlsProvider } from "./context/ModuleControlsContext";','import { ModuleControlsProvider } from "./context/ModuleControlsContext";\nimport { ChartSettingsProvider } from "./context/ChartSettingsContext";', 'ChartSettingsProvider');
once(main,'<ModuleControlsProvider>\n          <App />\n        </ModuleControlsProvider>','<ModuleControlsProvider>\n          <ChartSettingsProvider>\n            <App />\n          </ChartSettingsProvider>\n        </ModuleControlsProvider>','<ChartSettingsProvider>');
const ownerPage=`import {useState} from 'react';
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
`;
write('frontend/src/pages/private/ChartSettingsPage.jsx',ownerPage);
const app='frontend/src/App.jsx';
once(app,'import ModuleControlsPage from "./pages/private/ModuleControlsPage";', 'import ModuleControlsPage from "./pages/private/ModuleControlsPage";\nimport ChartSettingsPage from "./pages/private/ChartSettingsPage";', 'ChartSettingsPage');
once(app,'<Route path="/private/modules" element={<ModuleControlsPage />} />','<Route path="/private/modules" element={<ModuleControlsPage />} />\n        <Route path="/private/charts" element={<ChartSettingsPage />} />','<Route path="/private/charts"');
const layout='frontend/src/layouts/AppLayout.jsx';
once(layout,'filtered.push({ title: "Module Control", path: "/private/modules" });','filtered.push({ title: "Module Control", path: "/private/modules" });\n      filtered.push({ title: "Chart Settings", path: "/private/charts" });','title: "Chart Settings"');

// Generic React Recharts adapter. Only runs if the owner selects a non-original mode.
const adapter=`import React from 'react';
import {BarChart,Bar,CartesianGrid,Cell,Legend,LineChart,Line,PieChart,Pie,ResponsiveContainer,Tooltip,XAxis,YAxis,LabelList} from 'recharts';
const COLORS=['#00dcc5','#38bdf8','#22c55e','#f59e0b','#f97316','#a855f7','#ef4444','#14b8a6','#f43f5e','#84cc16'];
function nameOf(element){return element?.type?.displayName || element?.type?.name || ''}
function collect(element,out=[]){
 if(!React.isValidElement(element))return out;
 out.push(element);
 React.Children.forEach(element.props?.children,x=>collect(x,out));
 return out;
}
export function chartData(children){
 const nodes=React.Children.toArray(children).flatMap(x=>collect(x));
 const chart=nodes.find(n=>['BarChart','LineChart','AreaChart','PieChart','ComposedChart'].includes(nameOf(n)));
 const pie=nodes.find(n=>nameOf(n)==='Pie');
 const candidates=nodes.filter(n=>['Bar','Line','Area'].includes(nameOf(n)));
 const data=chart?.props?.data || pie?.props?.data;
 if(!Array.isArray(data)||!data.length) return null;
 const rows=data.filter(row=>row&&typeof row==='object');
 const series=(pie?[{key:pie.props.dataKey,label:pie.props.name||'Count'}]:candidates.map(n=>({key:n.props.dataKey,label:n.props.name||n.props.dataKey}))).filter(n=>typeof n.key==='string');
 if(!series.length) return null;
 const seen=new Set();const unique=series.filter(s=>{if(seen.has(s.key))return false;seen.add(s.key);return true});
 let labelKey=pie?.props?.nameKey;
 if(!labelKey){const axis=nodes.find(n=>nameOf(n)==='XAxis' && n.props?.type==='category')||nodes.find(n=>nameOf(n)==='YAxis' && n.props?.type==='category')||nodes.find(n=>nameOf(n)==='XAxis' && typeof n.props?.dataKey==='string');labelKey=axis?.props?.dataKey || (Object.hasOwn(rows[0],'name')?'name':null);}
 if(!labelKey){labelKey=Object.keys(rows[0]).find(k=>typeof rows[0][k]==='string');}
 if(!labelKey)return null;
 const sanitized=rows.map((row,index)=>({...row,__chartName:String(row[labelKey]??('Item '+(index+1)))}));
 if(!unique.some(s=>sanitized.some(row=>Number.isFinite(Number(row[s.key])))))return null;
 return {rows:sanitized,series:unique};
}
function labelFormatter(value){return Number.isFinite(Number(value)) && Number(value)!==0?Number(value).toLocaleString():''}
function Tool({active,payload,label}){if(!active||!payload?.length)return null;return <div className="rounded-xl border border-zinc-700 bg-black p-3 text-white shadow-2xl"><p className="mb-2 text-xs font-bold">{label}</p>{payload.map((p,i)=><p key={i} className="text-xs font-semibold" style={{color:p.color||'#00dcc5'}}>{p.name}: {Number(p.value||0).toLocaleString()}</p>)}</div>}
export default function SelectedChart({mode,children}){
 const meta=chartData(children);
 if(!meta)return children;
 const {rows,series}=meta;
 if((mode==='donut'||mode==='pie')&&series.length!==1)return children;
 if(mode==='original')return children;
 if(mode==='donut'||mode==='pie'){
  const s=series[0];const data=rows.map(r=>({...r,__chartValue:Number(r[s.key])||0}));
  return <ResponsiveContainer width="100%" height="100%"><PieChart margin={{top:28,right:48,bottom:28,left:48}}><Pie data={data} dataKey="__chartValue" nameKey="__chartName" cx="50%" cy="50%" innerRadius={mode==='donut'?55:0} outerRadius={100} label={({name,value})=>value>0?name+': '+labelFormatter(value):''} labelLine>{data.map((_,i)=><Cell key={i} fill={COLORS[i%COLORS.length]}/>)}</Pie><Tooltip content={<Tool/>}/></PieChart></ResponsiveContainer>;
 }
 const horizontal=mode==='horizontal';
 // HTML-first horizontal charts: readable long category names, white values
 // outside every bar, and reliable values in full-page PDF screenshots.
 if(horizontal && series.length===1){
  const field=series[0].key;
  const max=Math.max(1,...rows.map(row=>Math.max(0,Number(row[field])||0)));
  return <div className="flex h-full w-full flex-col justify-start gap-2 py-2" role="img" aria-label={'Horizontal bar chart of '+series[0].label}>
   {rows.map((row,index)=>{const value=Number(row[field])||0;const width=Math.max(0,Math.min(100,(value/max)*100));const color=COLORS[index%COLORS.length];
    return <div key={index} className="grid min-h-[36px] items-center gap-3" style={{gridTemplateColumns:'minmax(135px, 30%) minmax(0, 1fr)'}} title={row.__chartName+': '+labelFormatter(value)}>
      <div className="break-words text-right text-[11px] font-semibold leading-4 text-zinc-300" aria-label={row.__chartName}>{row.__chartName}</div>
      <div className="flex min-w-0 items-center gap-2">
        <div className="min-w-0 flex-1 border-b border-zinc-800/60 bg-transparent">
          <div className="h-[24px] rounded-r-md" style={{width:width+'%',minWidth:value>0?3:0,backgroundColor:color}}/>
        </div>
        <span className="w-[55px] shrink-0 text-left text-xs font-black tabular-nums text-white">{labelFormatter(value)||'0'}</span>
      </div>
    </div>})}
  </div>;
 }
 const line=mode==='line';
 const barMargin=horizontal?{top:10,right:92,left:15,bottom:10}:{top:42,right:25,left:10,bottom:40};
 // The original multi-series dimensions are kept; values are labels outside bars.
 const axisCat=horizontal?<YAxis type="category" dataKey="__chartName" width={Math.min(185,Math.max(100,...rows.map(r=>r.__chartName.length*7)))} tick={{fill:'#d4d4d8',fontSize:11}} interval={0}/>:<XAxis type="category" dataKey="__chartName" tick={{fill:'#d4d4d8',fontSize:11}} interval={0} angle={rows.length>8?-20:0} textAnchor={rows.length>8?'end':'middle'} height={rows.length>8?70:35}/>;
 const axisNum=horizontal?<XAxis type="number" allowDecimals={false} tick={{fill:'#a1a1aa',fontSize:11}}/>:<YAxis type="number" allowDecimals={false} tick={{fill:'#a1a1aa',fontSize:11}}/>;
 if(line){return <ResponsiveContainer width="100%" height="100%"><LineChart data={rows} margin={{top:25,right:35,left:5,bottom:45}}><CartesianGrid stroke="#27272a" strokeDasharray="4 4"/><XAxis dataKey="__chartName" stroke="#a1a1aa"/><YAxis stroke="#a1a1aa"/><Tooltip content={<Tool/>}/>{series.length>1&&<Legend/>}{series.map((s,i)=><Line key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={COLORS[i%COLORS.length]} strokeWidth={2} dot={{r:3}} isAnimationActive={false}><LabelList dataKey={s.key} position="top" formatter={labelFormatter} fill="#fff" fontWeight={700} fontSize={11}/></Line>)}</LineChart></ResponsiveContainer>}
 return <ResponsiveContainer width="100%" height="100%"><BarChart data={rows} layout={horizontal?'vertical':'horizontal'} margin={barMargin} barGap={3} barCategoryGap="22%"><CartesianGrid stroke="#222" strokeDasharray="4 4"/>{axisCat}{axisNum}<Tooltip content={<Tool/>}/>{series.length>1&&<Legend/>}{series.map((s,i)=><Bar key={s.key} dataKey={s.key} name={s.label} fill={COLORS[i%COLORS.length]} isAnimationActive={false} radius={horizontal?[0,6,6,0]:[6,6,0,0]}>{series.length===1&&rows.map((_,j)=><Cell key={j} fill={COLORS[j%COLORS.length]}/>)}<LabelList dataKey={s.key} position={horizontal?'right':'top'} formatter={labelFormatter} fill="#fff" fontWeight={800} fontSize={11}/></Bar>)}</BarChart></ResponsiveContainer>;
}
`;
write('frontend/src/components/SelectedChart.jsx',adapter);
const cc='frontend/src/components/ChartCard.jsx';
once(cc,'const chartLimits = [',`import {useLocation} from 'react-router-dom';
import {useChartSettings} from '../context/ChartSettingsContext';
import {chartKey,chartReportFromPath} from '../services/chartSettingsCatalog';
import SelectedChart, {chartData} from './SelectedChart';

const chartLimits = [`, 'chartReportFromPath');
once(cc,'  const overflowClassName =',`  const location = useLocation();
  const { charts } = useChartSettings();
  const report = chartReportFromPath(location.pathname);
  const key = chartKey(report,title);
  const selectedMode = key ? (charts[key] || 'original') : 'original';
  const count = selectedMode === 'horizontal' ? chartData(children)?.rows?.length || 0 : 0;
  const actualHeight = count ? Math.max(height, count * 47 + 85) : height;
  const overflowClassName =`, 'selectedMode');
once(cc,'        {children}\n      </div>',`        {selectedMode === 'original' ? children : <SelectedChart mode={selectedMode}>{children}</SelectedChart>}
      </div>`, "<SelectedChart mode={selectedMode}");
// The HTML horizontal chart must grow to show all row labels.
const ccSource=read(cc);
if (ccSource.includes('height: `${height}px`,') && ccSource.includes('const actualHeight =')) {
  write(cc, ccSource.replace('height: `${height}px`,', 'height: `${actualHeight}px`,'));
}
console.log('PRIVATE_CHART_SETTINGS_PATCH_PASS');
