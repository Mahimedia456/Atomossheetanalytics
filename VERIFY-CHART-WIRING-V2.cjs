const fs=require('fs');const path=require('path');
const root=process.cwd();
const load=p=>fs.readFileSync(path.join(root,p),'utf8');
const catalog=load('frontend/src/services/chartSettingsCatalog.js');
const card=load('frontend/src/components/ChartCard.jsx');
const selected=load('frontend/src/components/SelectedChart.jsx');
const global=load('frontend/src/pages/reports/rma/GlobalRmaPage.jsx');
const settings=load('frontend/src/pages/private/ChartSettingsPage.jsx');
const main=load('frontend/src/main.jsx');
const app=load('frontend/src/App.jsx');
const routes=load('backend/src/routes/chartSettingsRoutes.js');
const backend=load('backend/src/index.js');
const assertions=[
 ['chart settings provider installed',main.includes('<ChartSettingsProvider>')],
 ['owner chart settings route present',app.includes('path="/private/charts"')],
 ['owner role private settings page',settings.includes("user?.role!=='owner'")||settings.includes('user?.role !== "owner"')],
 ['chart setting GET/PUT owner-only backend',routes.includes("router.put('/',requireAuth,requirePrivateOwner")],
 ['backend chart settings route mounted',backend.includes('app.use("/api/chart-settings", chartSettingsRoutes)')],
 ['catalog chart defaults for Status',catalog.includes("'globalRma::RMA by Status':'horizontal'")],
 ['catalog chart defaults for Type',catalog.includes("'globalRma::RMA by Type':'horizontal'")],
 ['ChartCard explicit chart source',card.includes('data: chartSourceData')],
 ['ChartCard uses explicit source',card.includes('chartData(children, chartSourceData)')],
 ['ChartCard passes mode and source to chart',card.includes('data={chartSourceData}')],
 ['Global RMA Status data binding',/title="RMA by Status"\s+data=\{rmaStatusRows\}/.test(global)],
 ['Global RMA Type data binding',/title="RMA by Type"\s+data=\{rmaTypeRows\}/.test(global)],
 ['Horizontal HTML chart with outside counts',selected.includes('function HorizontalBars')&&selected.includes('text-white')],
 ['Chart modes connected', ['horizontal','vertical','donut','pie','line'].every(x=>selected.includes('"'+x+'"'))],
 ['No silent chart-data failure',selected.includes("could not be read for the selected view")],
];
let errors=0;for(const [name,ok] of assertions){console.log((ok?'PASS':'FAIL')+' '+name);if(!ok)errors++;}
if(errors)process.exit(1);
console.log('ATOMOS_CHART_SETTINGS_WIRING_V2_CHECKS_PASS');
