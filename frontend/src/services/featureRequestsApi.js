import { apiClient } from "./apiClient";

export async function fetchFeatureRequests({ dateFrom = "", dateTo = "", product = "", limit = 8000 } = {}) {
  const params = new URLSearchParams();
  if (dateFrom) params.set("dateFrom", dateFrom);
  if (dateTo) params.set("dateTo", dateTo);
  /* ATOMOS_RUSH_FEATURE_FILTERS_V1: product query */
  if (product) params.set('product', product);
  params.set("limit", String(limit));
  const { data } = await apiClient.get(`/feature-requests?${params.toString()}`);
  return data;
}

export async function syncFeatureRequests() {
  // This reuses the Tickets sync, so Feature Requests and Tickets stay consistent.
  const { data } = await apiClient.post("/feature-requests/sync");
  return data;
}
