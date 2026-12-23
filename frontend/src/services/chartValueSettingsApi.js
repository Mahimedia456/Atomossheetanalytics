import { apiClient } from './apiClient';

export async function getChartValueLimits() {
  const { data } = await apiClient.get('/chart-settings/values');
  return data;
}

export async function putChartValueLimit(key, limit) {
  const { data } = await apiClient.put('/chart-settings/values', { key, limit });
  return data;
}

// ATOMOS_OWNER_SETTINGS_3TABS_V1
