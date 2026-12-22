import { Navigate, useLocation } from "react-router-dom";
import { useModuleControls } from "../context/ModuleControlsContext";
import { moduleKeyForPath, safeLandingPath } from "../services/moduleControlsApi";
import { Loader2 } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function ProtectedRoute({
  children,
  roles = [],
  permission = "",
}) {
  const { user, loading, isAuthenticated, hasRole, hasPermission } = useAuth();
  const location = useLocation();
  const { modules, loading: controlsLoading } = useModuleControls();
  const moduleKey = moduleKeyForPath(location.pathname);

  if (loading || (isAuthenticated && controlsLoading)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-atomos-bg text-white">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-atomos-cyan" />
        Loading secure workspace...
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (moduleKey && modules[moduleKey] === false) {
    return <Navigate to={safeLandingPath(modules, user)} replace />;
  }

  if (roles.length && !hasRole(...roles)) {
    return <Navigate to={safeLandingPath(modules, user)} replace />;
  }

  if (permission && !hasPermission(permission)) {
    return <Navigate to={safeLandingPath(modules, user)} replace />;
  }

  return children;
}
// ATOMOS_OWNER_MODULE_CONTROLS_V1
