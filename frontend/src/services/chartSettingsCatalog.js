export const REPORT_CHARTS = [
 {id:'tickets',label:'Tickets',titles:['Date-wise Tickets','Product-wise Tickets','Category-wise Tickets','Region-wise Tickets','TSE / Agent-wise Tickets']},
 {id:'featureRequests',label:'Feature Requests',titles:['Feature Requests by Month','Feature Requests by Priority','Top Products with Feature Requests']},
 {id:'globalRma',label:'Global RMA',titles:['USA / EMEA / HK / APAC RMA Distribution','RMA by Status','Action Taken','RMA by Type','RMA by Customer Channel','RMA Product Trend — High / Low','Fault Category Trend — High / Low','Return Date-wise RMA Count','Year and Category-wise RMA Count','Action and Product Name','Replacement Units by Device Name','Stock Received vs Stock Sent','Stock Sent by Device Name']},
 {id:'rushRma',label:'Rush RMA',titles:['Month-wise Actual RMA','Product-wise Actual RMA','Sent Out Summary','D Stock Received','Pending Summary','Region-wise RMA','Stock Received Summary']},
 {id:'satisfaction',label:'Satisfaction',titles:['Date-wise Satisfaction','Category-wise Satisfaction','Good vs Bad Satisfaction','With Comment vs Without Comment','Good / Bad Comment Analysis','Agent Satisfaction Performance']},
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
// ATOMOS_SAT_AGENT_CHART_CATALOG_V1
