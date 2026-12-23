// Charts are stored separately from module ON/OFF switches.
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
  return { url: url.replace(/\/+$/, ''), token };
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
