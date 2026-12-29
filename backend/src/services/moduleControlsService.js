import { readFile, writeFile, mkdir, rename } from "node:fs/promises";
import path from "node:path";

// Initial rollout: Satisfaction and Agents are hidden for EVERY account.
// Remaining modules continue working normally until the private owner changes them.
export const DEFAULT_MODULES = Object.freeze({
  home: true,
  tickets: true,
  featureRequests: true,
  globalRma: true,
  rushRma: true,
  satisfaction: false,
  satisfactionAgentPerformance: true,
  agents: false,
  social: true,
});
export const MODULE_KEYS = Object.freeze(Object.keys(DEFAULT_MODULES));
const KEY = "atomos:module-controls:v1";

const isCloud = () => process.env.VERCEL === "1" || process.env.NODE_ENV === "production";
const localFile = () => path.resolve(process.cwd(), ".atomos-module-controls.local.json");

function redisCredentials() {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || "";
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || "";
  if (!url || !token) return null;
  if (!/^https:\/\//i.test(url)) throw new Error("Redis REST endpoint must use HTTPS.");
  return { url: url.replace(/\/+$/, ""), token };
}

export function isModuleStoreWritable() {
  return Boolean(redisCredentials()) || !isCloud();
}

function normalizeModules(raw) {
  const result = { ...DEFAULT_MODULES };
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    for (const key of MODULE_KEYS) {
      if (typeof raw[key] === "boolean") result[key] = raw[key];
    }
  }
  return result;
}

async function redisCommand(credentials, command) {
  const response = await fetch(credentials.url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${credentials.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(command),
    signal: AbortSignal.timeout(7500),
  });
  if (!response.ok) throw new Error("Module settings storage unavailable.");
  const data = await response.json();
  if (data.error) throw new Error("Module settings storage rejected the request.");
  return data.result;
}

export async function readModuleControls() {
  const credentials = redisCredentials();
  if (credentials) {
    const value = await redisCommand(credentials, ["GET", KEY]);
    return normalizeModules(value ? JSON.parse(value) : null);
  }
  if (isCloud()) return { ...DEFAULT_MODULES }; // No transient serverless writes.
  try {
    return normalizeModules(JSON.parse(await readFile(localFile(), "utf8")));
  } catch (error) {
    if (error.code === "ENOENT") return { ...DEFAULT_MODULES };
    throw error;
  }
}

export async function saveModuleControl(key, enabled) {
  if (!MODULE_KEYS.includes(key) || typeof enabled !== "boolean") {
    const error = new Error("Invalid module setting.");
    error.status = 400;
    throw error;
  }
  if (!isModuleStoreWritable()) {
    const error = new Error("Persistent module storage is not configured. Set Upstash Redis REST environment variables on Vercel first.");
    error.status = 503;
    throw error;
  }
  const current = await readModuleControls();
  const result = normalizeModules({ ...current, [key]: enabled });
  const credentials = redisCredentials();
  if (credentials) {
    await redisCommand(credentials, ["SET", KEY, JSON.stringify(result)]);
  } else {
    const file = localFile();
    await mkdir(path.dirname(file), { recursive: true });
    const tmp = `${file}.${process.pid}.tmp`;
    await writeFile(tmp, JSON.stringify(result, null, 2), { mode: 0o600 });
    await rename(tmp, file);
  }
  return result;
}
// ATOMOS_SAT_AGENT_MODULE_BACKEND_V1
