// Independent owner-controlled chart value limits. No report data is modified.
const REDIS_KEY = 'atomos:private-chart-values:v1';
const VALID_LIMITS = Object.freeze(['default', '10', '25', '50', 'all']);
const VALID_KEY = /^[a-zA-Z][a-zA-Z0-9]*::.{2,150}$/;

function credentials() {
  const url = (process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '').trim();
  const token = (process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '').trim();
  if (!url || !token) return null;
  if (!url.startsWith('https://')) throw new Error('Redis URL must use HTTPS.');
  return { url: url.replace(/\/+$/, ''), token };
}

export function chartValueStorageReady() { return Boolean(credentials()); }

async function redisCommand(command) {
  const cfg = credentials();
  if (!cfg) return null;
  const response = await fetch(cfg.url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${cfg.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(command),
    signal: AbortSignal.timeout(7500),
  });
  if (!response.ok) throw new Error('Chart value storage temporarily unavailable.');
  const body = await response.json();
  if (body.error) throw new Error('Chart value storage rejected the request.');
  return body.result;
}

export async function readChartValueLimits() {
  const values = await redisCommand(['HGETALL', REDIS_KEY]);
  const out = {};
  // Upstash REST HGETALL normally responds with [field,value,field,value].
  if (Array.isArray(values)) {
    for (let i = 0; i + 1 < values.length; i += 2) {
      const key = String(values[i]);
      const limit = String(values[i + 1]);
      if (VALID_KEY.test(key) && VALID_LIMITS.includes(limit)) out[key] = limit;
    }
  } else if (values && typeof values === 'object') {
    for (const [key, raw] of Object.entries(values)) {
      if (VALID_KEY.test(key) && VALID_LIMITS.includes(raw)) out[key] = raw;
    }
  }
  return out;
}

export async function saveChartValueLimit(key, limit) {
  if (typeof key !== 'string' || !VALID_KEY.test(key) || !VALID_LIMITS.includes(limit)) {
    const error = new Error('Invalid chart or value limit.');
    error.status = 400;
    throw error;
  }
  if (!chartValueStorageReady()) {
    const error = new Error('Persistent Redis storage is not configured.');
    error.status = 503;
    throw error;
  }
  // HSET stores one field atomically so simultaneous owner edits do not overwrite others.
  await redisCommand(['HSET', REDIS_KEY, key, limit]);
  return readChartValueLimits();
}

// ATOMOS_OWNER_SETTINGS_3TABS_V1
