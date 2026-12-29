import { apiClient } from './apiClient';

export async function getChartVisibility() {
  const { data } = await apiClient.get('/chart-settings/visibility');
  return data;
}

export async function putChartVisibility(key, visible) {
  const { data } = await apiClient.put('/chart-settings/visibility', { key, visible });
  return data;
}
