// Shared chart ON/OFF visibility. Absent keys default to visible.
// Stored separately from chart design, value limits, and module switches.
const REDIS_KEY = 'atomos:private-chart-visibility:v1';
const KEY_PATTERN = /^[a-zA-Z][a-zA-Z0-9]*::.{2,150}$/;

function credentials() {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '';
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '';
  if (!url || !token) return null;
  if (!/^https:\/\//i.test(url)) throw new Error('Graph visibility Redis URL must use HTTPS.');
  return { url: url.replace(/\/+$/, ''), token };
}

export function chartVisibilityStorageReady() {
  return Boolean(credentials());
}

async function redisCommand(command) {
  const settings = credentials();
  if (!settings) return null;
  const response = await fetch(settings.url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${settings.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(command),
    signal: AbortSignal.timeout(7500),
  });
  if (!response.ok) throw new Error('Chart visibility Redis connection failed.');
  const body = await response.json();
  if (body.error) throw new Error('Chart visibility Redis command failed.');
  return body.result;
}

function normalize(source) {
  const entries = Array.isArray(source)
    ? Array.from({ length: Math.floor(source.length / 2) }, (_, index) => [source[index * 2], source[index * 2 + 1]])
    : source && typeof source === 'object' ? Object.entries(source) : [];
  const result = {};
  for (const [key, value] of entries) {
    if (!KEY_PATTERN.test(String(key))) continue;
    // Redis strings '0' / '1', with booleans tolerated for future migrations.
    if (value === '0' || value === 0 || value === false) result[key] = false;
    if (value === '1' || value === 1 || value === true) result[key] = true;
  }
  return result;
}

export async function readChartVisibility() {
  if (!chartVisibilityStorageReady()) return {};
  return normalize(await redisCommand(['HGETALL', REDIS_KEY]));
}

export async function saveChartVisibility(key, visible) {
  if (typeof key !== 'string' || !KEY_PATTERN.test(key) || typeof visible !== 'boolean') {
    const error = new Error('Invalid chart visibility selection.');
    error.status = 400;
    throw error;
  }
  if (!chartVisibilityStorageReady()) {
    const error = new Error('Persistent Redis storage is not configured for graph visibility.');
    error.status = 503;
    throw error;
  }
  // Atomic field update: simultaneous switches never overwrite another chart.
  await redisCommand(['HSET', REDIS_KEY, key, visible ? '1' : '0']);
  return readChartVisibility();
}
