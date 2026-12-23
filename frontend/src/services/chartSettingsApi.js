import { apiClient } from './apiClient';
export async function getChartSettings(){const {data}=await apiClient.get('/chart-settings');return data;}
export async function setChartSetting(key,type){const {data}=await apiClient.put('/chart-settings',{key,type});return data;}
