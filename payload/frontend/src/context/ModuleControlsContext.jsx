import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useAuth } from "./AuthContext";
import { DEFAULT_MODULES, fetchModuleControls, updateModuleControl } from "../services/moduleControlsApi";

const Context = createContext(null);
export function ModuleControlsProvider({ children }) {
  const { isAuthenticated, token } = useAuth();
  const [modules, setModules] = useState({ ...DEFAULT_MODULES });
  const [loading, setLoading] = useState(true);
  const [storageReady, setStorageReady] = useState(false);
  const [error, setError] = useState("");
  const refresh = useCallback(async () => {
    if (!token) return;
    try {
      const data = await fetchModuleControls();
      setModules({ ...DEFAULT_MODULES, ...data.modules });
      setStorageReady(Boolean(data.storageReady));
      setError("");
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || "Module settings unavailable.");
      // Fail closed for sensitive modules if server is unavailable.
      setModules((last) => ({ ...last, satisfaction: false, agents: false }));
    } finally { setLoading(false); }
  }, [token]);
  useEffect(() => {
    if (!isAuthenticated) {
      setLoading(false);
      setModules({ ...DEFAULT_MODULES });
      return;
    }
    setLoading(true);
    refresh();
    const interval = window.setInterval(refresh, 15000);
    const onFocus = () => { refresh(); };
    window.addEventListener("focus", onFocus);
    return () => { clearInterval(interval); window.removeEventListener("focus", onFocus); };
  }, [isAuthenticated, refresh]);
  const update = useCallback(async (key, enabled) => {
    const data = await updateModuleControl(key, enabled);
    setModules({ ...DEFAULT_MODULES, ...data.modules });
    setStorageReady(Boolean(data.storageReady));
    return data;
  }, []);
  const value = useMemo(() => ({ modules, loading, error, storageReady, refresh, update }), [modules, loading, error, storageReady, refresh, update]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useModuleControls() {
  const context = useContext(Context);
  if (!context) throw new Error("ModuleControlsProvider missing");
  return context;
}
