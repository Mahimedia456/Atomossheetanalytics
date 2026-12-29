import {
  createContext, useCallback, useContext, useEffect, useMemo, useState,
} from 'react';
import { useAuth } from './AuthContext';
import { CHART_DEFAULTS } from '../services/chartSettingsCatalog';
import { getChartSettings, setChartSetting } from '../services/chartSettingsApi';
import { getChartValueLimits, putChartValueLimit } from '../services/chartValueSettingsApi';
import { getChartVisibility, putChartVisibility } from '../services/chartVisibilityApi';

const Context = createContext(null);

export function ChartSettingsProvider({ children }) {
  const { token, isAuthenticated } = useAuth();
  const [charts, setCharts] = useState({ ...CHART_DEFAULTS });
  const [values, setValues] = useState({});
  const [visibility, setVisibility] = useState({});
  const [visibilityReady, setVisibilityReady] = useState(false);
  const [visibilityError, setVisibilityError] = useState('');
  const [storageReady, setStorageReady] = useState(false);
  const [valuesReady, setValuesReady] = useState(false);
  const [error, setError] = useState('');
  const [valuesError, setValuesError] = useState('');
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    // Read independently: temporary failure in the values API must not break existing chart settings.
    const [chartResult, valueResult, visibilityResult] = await Promise.allSettled([
      getChartSettings(), getChartValueLimits(), getChartVisibility(),
    ]);
    if (chartResult.status === 'fulfilled') {
      setCharts({ ...CHART_DEFAULTS, ...(chartResult.value.charts || {}) });
      setStorageReady(Boolean(chartResult.value.storageReady));
      setError('');
    } else {
      const err = chartResult.reason;
      setError(err?.response?.data?.message || err?.message || 'Chart settings unavailable.');
    }
    if (valueResult.status === 'fulfilled') {
      setValues(valueResult.value.limits || {});
      setValuesReady(Boolean(valueResult.value.storageReady));
      setValuesError('');
    } else {
      const err = valueResult.reason;
      setValuesError(err?.response?.data?.message || err?.message || 'Chart value settings unavailable.');
    }
    if (visibilityResult.status === 'fulfilled') {
      setVisibility(visibilityResult.value.visibility || {});
      setVisibilityReady(Boolean(visibilityResult.value.storageReady));
      setVisibilityError('');
    } else {
      const err = visibilityResult.reason;
      setVisibilityError(err?.response?.data?.message || err?.message || 'Graph visibility unavailable.');
    }
    setLoading(false);
  }, [token]);

  useEffect(() => {
    if (!isAuthenticated) {
      setCharts({ ...CHART_DEFAULTS });
      setValues({});
      setVisibility({});
      setVisibilityReady(false);
      setVisibilityError('');
      setStorageReady(false);
      setValuesReady(false);
      setError('');
      setValuesError('');
      setLoading(false);
      return;
    }
    refresh();
    const interval = window.setInterval(refresh, 15000);
    const focus = () => refresh();
    window.addEventListener('focus', focus);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', focus);
    };
  }, [isAuthenticated, refresh]);

  const update = useCallback(async (key, type) => {
    const data = await setChartSetting(key, type);
    setCharts({ ...CHART_DEFAULTS, ...(data.charts || {}) });
    setStorageReady(Boolean(data.storageReady));
    return data;
  }, []);

  const updateValue = useCallback(async (key, limit) => {
    const data = await putChartValueLimit(key, limit);
    setValues(data.limits || {});
    setValuesReady(Boolean(data.storageReady));
    return data;
  }, []);

  const updateVisibility = useCallback(async (key, visible) => {
    const data = await putChartVisibility(key, visible);
    setVisibility(data.visibility || {});
    setVisibilityReady(Boolean(data.storageReady));
    return data;
  }, []);

  const value = useMemo(() => ({
    charts, values, visibility, storageReady, valuesReady, visibilityReady, error, valuesError, visibilityError,
    loading, refresh, update, updateValue, updateVisibility,
  }), [charts, values, visibility, storageReady, valuesReady, visibilityReady, error, valuesError, visibilityError,
    loading, refresh, update, updateValue, updateVisibility]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useChartSettings() {
  const context = useContext(Context);
  if (!context) throw new Error('ChartSettingsProvider missing');
  return context;
}

// ATOMOS_OWNER_SETTINGS_3TABS_V1

// ATOMOS_GRAPH_VISIBILITY_V1
