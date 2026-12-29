import { apiClient } from "./apiClient";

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

export async function fetchModuleControls() {
  const { data } = await apiClient.get("/module-controls", {
    headers: { "Cache-Control": "no-cache" },
  });
  return data;
}
export async function updateModuleControl(module, enabled) {
  const { data } = await apiClient.put("/module-controls", { module, enabled });
  return data;
}
export function moduleKeyForPath(pathname = "") {
  if (pathname === "/") return "home";
  if (pathname.startsWith("/reports/tickets")) return "tickets";
  if (pathname.startsWith("/reports/feature-requests") || pathname.startsWith("/reports/features")) return "featureRequests";
  if (pathname.startsWith("/reports/satisfaction")) return "satisfaction";
  if (pathname.startsWith("/reports/rush-rma")) return "rushRma";
  if (pathname.startsWith("/reports/rma")) return "globalRma";
  if (pathname.startsWith("/reports/agents")) return "agents";
  if (pathname.startsWith("/reports/social")) return "social";
  return null;
}
export function safeLandingPath(modules, user) {
  if (user?.role === "owner") return "/private/settings?tab=modules";
  const paths = [
    ["home", "/", "dashboard:view"],
    ["tickets", "/reports/tickets", "tickets:view"],
    ["featureRequests", "/reports/feature-requests", "tickets:view"],
    ["globalRma", "/reports/rma", "rma:view"],
    ["rushRma", "/reports/rush-rma", "rush-rma:view"],
    ["social", "/reports/social", "social:view"],
    ["satisfaction", "/reports/satisfaction", "satisfaction:view"],
    ["agents", "/reports/agents", "agents:view"],
  ];
  for (const [key, url, permission] of paths) {
    if (modules?.[key] && user?.permissions?.includes(permission)) {
      if (key === "home" && user?.role !== "admin") continue;
      return url;
    }
  }
  return "/no-access";
}
// ATOMOS_SAT_AGENT_MODULE_FRONTEND_V1
