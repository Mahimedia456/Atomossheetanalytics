import React from 'react';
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
