import {
  syncTickets,
} from "./ticketApi";
import { DEFAULT_MODULES, fetchModuleControls } from "./moduleControlsApi";

import {
  syncSatisfaction,
} from "./satisfactionApi";

import {
  syncGlobalRma,
} from "./globalrmaApi";

import {
  syncGlobalRma as syncRushRma,
} from "./rmaApi";

import {
  syncSocial,
} from "./socialApi";

import {
  syncAgents,
} from "./agentApi";

export const AUTO_SYNC_STORAGE_KEY =
  "atomos_dashboard_last_auto_sync";

export const AUTO_SYNC_RESULT_KEY =
  "atomos_dashboard_last_auto_sync_result";

export const AUTO_SYNC_COMPLETED_EVENT =
  "atomos:auto-sync-completed";

export const AUTO_SYNC_STARTED_EVENT =
  "atomos:auto-sync-started";

const DEFAULT_AUTO_SYNC_TTL =
  10 * 60 * 1000;

let activeSyncPromise = null;

function toFiniteNumber(value) {
  const number = Number(value);

  return Number.isFinite(number)
    ? number
    : null;
}

function getFirstNumber(
  source,
  paths = [],
) {
  for (const path of paths) {
    const value = path
      .split(".")
      .reduce(
        (current, key) =>
          current?.[key],
        source,
      );

    const number =
      toFiniteNumber(value);

    if (number !== null) {
      return number;
    }
  }

  return null;
}

function getModuleCount(
  moduleName,
  response,
) {
  const commonPaths = [
    "total",
    "count",
    "totalRows",
    "totalSourceRows",
    "sourceCounts.total",
    "counts.total",
    "analytics.total",
    "analytics.totalRecords",
    "analytics.totalTickets",
    "analytics.totalResponses",
    "analytics.totalRma",
    "analytics.totalQueries",
  ];

  const modulePaths = {
    tickets: [
      "analytics.totalTickets",
      "tickets",
      ...commonPaths,
    ],

    satisfaction: [
      "analytics.totalResponses",
      "satisfaction",
      ...commonPaths,
    ],

    globalRma: [
      "analytics.totalRma",
      "sourceCounts.total",
      "globalRma",
      ...commonPaths,
    ],

    rushRma: [
      "analytics.totalRma",
      "rushRma",
      "rma",
      ...commonPaths,
    ],

    social: [
      "analytics.totalQueries",
      "analytics.totalRecords",
      "social",
      ...commonPaths,
    ],

    agents: [
      "analytics.totalTickets",
      "analytics.totalAgents",
      "agents",
      ...commonPaths,
    ],
  };

  return getFirstNumber(
    response,
    modulePaths[moduleName] ||
      commonPaths,
  );
}

function normalizeError(error) {
  return (
    error?.response?.data?.message ||
    error?.message ||
    "Sync failed."
  );
}

function saveSyncResult(result) {
  try {
    localStorage.setItem(
      AUTO_SYNC_STORAGE_KEY,
      String(result.syncedAtMs),
    );

    localStorage.setItem(
      AUTO_SYNC_RESULT_KEY,
      JSON.stringify(result),
    );
  } catch {
    // Browser storage unavailable.
  }
}

export function clearAutoSyncResult() {
  try {
    localStorage.removeItem(
      AUTO_SYNC_STORAGE_KEY,
    );

    localStorage.removeItem(
      AUTO_SYNC_RESULT_KEY,
    );

    localStorage.removeItem(
      "atomos_last_sync",
    );

    localStorage.removeItem(
      "atomos_ticket_last_sync",
    );
  } catch {
    // Browser storage unavailable.
  }
}

export function getLastAutoSyncResult() {
  try {
    const raw = localStorage.getItem(
      AUTO_SYNC_RESULT_KEY,
    );

    return raw
      ? JSON.parse(raw)
      : null;
  } catch {
    return null;
  }
}

export function getLastAutoSyncTime() {
  try {
    const value = Number(
      localStorage.getItem(
        AUTO_SYNC_STORAGE_KEY,
      ),
    );

    return Number.isFinite(value)
      ? value
      : 0;
  } catch {
    return 0;
  }
}

export function shouldRunAutoSync({
  force = false,
  ttlMs = DEFAULT_AUTO_SYNC_TTL,
} = {}) {
  if (force) {
    return true;
  }

  const lastSync =
    getLastAutoSyncTime();

  if (!lastSync) {
    return true;
  }

  return (
    Date.now() - lastSync >= ttlMs
  );
}

export async function syncAllDashboardModules({
  force = false,
  ttlMs = DEFAULT_AUTO_SYNC_TTL,
} = {}) {
  /*
   * When another route requests sync while one is already running,
   * return the same promise rather than starting duplicate requests.
   */
  if (activeSyncPromise) {
    return activeSyncPromise;
  }

  if (
    !shouldRunAutoSync({
      force,
      ttlMs,
    })
  ) {
    return {
      skipped: true,
      reason: "fresh",
      result:
        getLastAutoSyncResult(),
    };
  }

  window.dispatchEvent(
    new CustomEvent(
      AUTO_SYNC_STARTED_EVENT,
    ),
  );

  activeSyncPromise = (async () => {
    let enabledFlags = DEFAULT_MODULES;
    try { const data = await fetchModuleControls(); enabledFlags = { ...DEFAULT_MODULES, ...data.modules }; } catch { /* API guards remain authoritative */ }
    const tasks = [
      {
        key: "tickets",
        label: "Tickets",
        sync: syncTickets,
      },
      {
        key: "satisfaction",
        label: "Satisfaction",
        sync: syncSatisfaction,
      },
      {
        key: "globalRma",
        label: "Global RMA",
        sync: syncGlobalRma,
      },
      {
        key: "rushRma",
        label: "Rush RMA",
        sync: syncRushRma,
      },
      {
        key: "social",
        label: "Social",
        sync: syncSocial,
      },
      {
        key: "agents",
        label: "Agent Performance",
        sync: syncAgents,
      },
    ];

    const enabledTasks = tasks.filter((task) => enabledFlags[task.key] !== false);
    const settled =
      await Promise.allSettled(
        enabledTasks.map((task) =>
          task.sync(),
        ),
      );

    const modules = {};

    settled.forEach(
      (entry, index) => {
        const task =
          enabledTasks[index];

        if (
          entry.status ===
          "fulfilled"
        ) {
          modules[task.key] = {
            label: task.label,
            ok: true,
            count: getModuleCount(
              task.key,
              entry.value,
            ),
            response: entry.value,
          };

          return;
        }

        modules[task.key] = {
          label: task.label,
          ok: false,
          count: null,
          error: normalizeError(
            entry.reason,
          ),
        };
      },
    );

    const successful =
      Object.values(modules).filter(
        (module) => module.ok,
      ).length;

    const failed =
      Object.values(modules).length -
      successful;

    const result = {
      ok: failed === 0,
      partial:
        successful > 0 &&
        failed > 0,
      successful,
      failed,
      modules,
      syncedAt:
        new Date().toISOString(),
      syncedAtMs: Date.now(),
    };

    saveSyncResult(result);

    window.dispatchEvent(
      new CustomEvent(
        AUTO_SYNC_COMPLETED_EVENT,
        {
          detail: result,
        },
      ),
    );

    return {
      skipped: false,
      result,
    };
  })();

  try {
    return await activeSyncPromise;
  } finally {
    activeSyncPromise = null;
  }
}
// ATOMOS_OWNER_MODULE_CONTROLS_V1
