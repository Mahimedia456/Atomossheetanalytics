import { createContext,useCallback,useContext,useEffect,useMemo,useState } from 'react';
import {useAuth} from './AuthContext';
import {CHART_DEFAULTS} from '../services/chartSettingsCatalog';
import {getChartSettings,setChartSetting} from '../services/chartSettingsApi';
const Context=createContext(null);
export function ChartSettingsProvider({children}){
  const {token,isAuthenticated}=useAuth();
  const [charts,setCharts]=useState({...CHART_DEFAULTS});
  const [storageReady,setStorageReady]=useState(false);
  const [error,setError]=useState('');
  const [loading,setLoading]=useState(false);
  const refresh=useCallback(async()=>{
    if(!token)return;
    setLoading(true);
    try{const data=await getChartSettings();setCharts({...CHART_DEFAULTS,...data.charts});setStorageReady(Boolean(data.storageReady));setError('');}
    catch(err){setError(err?.response?.data?.message || err.message || 'Chart configuration unavailable.');}
    finally{setLoading(false)}
  },[token]);
  useEffect(()=>{
    if(!isAuthenticated){setCharts({...CHART_DEFAULTS});setStorageReady(false);setError('');return;}
    refresh();const timer=window.setInterval(refresh,15000);const focus=()=>refresh();window.addEventListener('focus',focus);
    return()=>{window.clearInterval(timer);window.removeEventListener('focus',focus)};
  },[isAuthenticated,refresh]);
  const update=useCallback(async(key,type)=>{const data=await setChartSetting(key,type);setCharts({...CHART_DEFAULTS,...data.charts});setStorageReady(Boolean(data.storageReady));return data;},[]);
  const value=useMemo(()=>({charts,storageReady,error,loading,refresh,update}),[charts,storageReady,error,loading,refresh,update]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useChartSettings(){const c=useContext(Context);if(!c)throw Error('ChartSettingsProvider missing');return c;}
