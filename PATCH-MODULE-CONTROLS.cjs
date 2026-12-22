const fs = require('node:fs');
const path = require('node:path');
const root = process.cwd();
const marker = 'ATOMOS_OWNER_MODULE_CONTROLS_V1';
function patch(rel, update) {
  const file = path.join(root, rel);
  if (!fs.existsSync(file)) throw new Error(`Missing required existing source: ${rel}`);
  const before = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
  if (before.includes(marker)) { console.log('ALREADY_PATCHED', rel); return; }
  const after = update(before);
  if (after === before) throw new Error(`Missing integration anchor: ${rel}`);
  fs.writeFileSync(file, `${after}\n// ${marker}\n`, 'utf8');
  console.log('PATCHED', rel);
}
function once(s, old, newer, label) {
  const index = s.indexOf(old);
  if (index < 0) throw new Error(`Anchor not found: ${label}`);
  return s.slice(0, index) + newer + s.slice(index + old.length);
}
function regexOnce(s, pattern, replace, label) {
  if (!pattern.test(s)) throw new Error(`Anchor not found: ${label}`);
  pattern.lastIndex = 0;
  return s.replace(pattern, replace);
}

patch('backend/src/services/authService.js', s => {
  s = once(s, 'import jwt from "jsonwebtoken";', 'import jwt from "jsonwebtoken";\nimport bcrypt from "bcryptjs";', 'jwt import');
  s = once(s, '  const users = buildDemoUsers();', `  const users = buildDemoUsers();
  const ownerEmail = String(process.env.OWNER_EMAIL || "").trim().toLowerCase();
  const ownerHash = String(process.env.OWNER_PASSWORD_HASH || "").trim();
  if (ownerEmail && ownerHash) {
    users.push({
      id: \`owner:\${ownerEmail}\`,
      name: "Private Owner",
      email: ownerEmail,
      passwordHash: ownerHash,
      role: "owner",
      permissions: ["dashboard:view", "tickets:view", "satisfaction:view", "rma:view", "agents:view", "rush-rma:view", "social:view", "admin:view", "controls:manage"],
    });
  }`, 'demo users');
  s = once(s, '  const isValid = password === user.password;', '  const isValid = user.role === "owner"\n    ? await bcrypt.compare(String(password || ""), user.passwordHash)\n    : password === user.password;', 'password validation');
  s = once(s, '  const { password: hiddenPassword, ...safeUser } = user;', '  const { password: hiddenPassword, passwordHash: hiddenHash, ...safeUser } = user;', 'safe user serialization');
  return s;
});

patch('backend/src/index.js', s => {
  s = once(s, 'import ticketRoutes from "./routes/ticketRoutes.js";', `import ticketRoutes from "./routes/ticketRoutes.js";
import moduleControlsRoutes from "./routes/moduleControlsRoutes.js";
import { requireModuleEnabled } from "./middleware/moduleAccessMiddleware.js";
import { requireAuth, requirePermission } from "./middleware/authMiddleware.js";`, 'backend imports');
  s = once(s, 'app.use("/api/auth", authRoutes);', 'app.use("/api/auth", authRoutes);\napp.use("/api/module-controls", moduleControlsRoutes);', 'api auth mount');
  const mounts = [
    ['/api/tickets','tickets'],
    ['/api/satisfaction','satisfaction'],
    ['/api/ai/satisfaction','satisfaction'],
    ['/api/rma','rushRma'],
    ['/api/global-rma','globalRma'],
    ['/api/social','social'],
    ['/api/agents','agents'],
    ['/api/feature-requests','featureRequests'],
  ];
  let found=0;
  for (const [url,key] of mounts) {
    const match = new RegExp(`app\\.use\\(\\s*["']${url}["']\\s*,\\s*([A-Za-z0-9_]+)\\s*\\)\\s*;`, 'g');
    if (match.test(s)) {
      match.lastIndex=0;
      s=s.replace(match, (_whole, router)=>{
        found++;
        const guards = key==='agents' ? ', requireAuth, requirePermission("agents:view")' : '';
        return `app.use("${url}", requireModuleEnabled("${key}")${guards}, ${router});`;
      });
    }
  }
  if(found < 7) throw new Error(`Expected 7 report API routes; found ${found}. Stop to preserve current backend.`);
  return s;
});

patch('frontend/src/main.jsx', s => {
  s = once(s, 'import { AuthProvider } from "./context/AuthContext";', 'import { AuthProvider } from "./context/AuthContext";\nimport { ModuleControlsProvider } from "./context/ModuleControlsContext";', 'frontend provider import');
  return once(s, '        <App />', '        <ModuleControlsProvider>\n          <App />\n        </ModuleControlsProvider>', 'frontend provider mount');
});

patch('frontend/src/App.jsx', s => {
  s = once(s, 'import ProtectedRoute from "./components/ProtectedRoute";', 'import ProtectedRoute from "./components/ProtectedRoute";\nimport ModuleControlsPage from "./pages/private/ModuleControlsPage";', 'app import');
  const m=/<Route\s+path=["']\/reports\/tickets["']/;
  s=regexOnce(s,m, '<Route path="/private/modules" element={<ModuleControlsPage />} />\n\n        <Route\n          path="/reports/tickets"', 'ticket route insert private owner route');
  return once(s, '      <Route\n        path="*"', '      <Route path="/no-access" element={<div className="min-h-screen bg-black p-10 text-white"><h1 className="text-2xl font-bold">No modules currently available</h1><p className="mt-2 text-zinc-400">Contact the workspace owner.</p></div>} />\n      <Route\n        path="*"', 'empty access route');
});

patch('frontend/src/components/ProtectedRoute.jsx', s => {
  s=once(s, 'import { Navigate } from "react-router-dom";', 'import { Navigate, useLocation } from "react-router-dom";\nimport { useModuleControls } from "../context/ModuleControlsContext";\nimport { moduleKeyForPath, safeLandingPath } from "../services/moduleControlsApi";', 'protected route imports');
  s=once(s, '  const { user, loading, isAuthenticated, hasRole, hasPermission } = useAuth();', `  const { user, loading, isAuthenticated, hasRole, hasPermission } = useAuth();
  const location = useLocation();
  const { modules, loading: controlsLoading } = useModuleControls();
  const moduleKey = moduleKeyForPath(location.pathname);`, 'protected route state');
  s=once(s, '  if (loading) {', '  if (loading || (isAuthenticated && controlsLoading)) {', 'protected loading state');
  s=once(s, '  if (roles.length && !hasRole(...roles)) {', `  if (moduleKey && modules[moduleKey] === false) {
    return <Navigate to={safeLandingPath(modules, user)} replace />;
  }

  if (roles.length && !hasRole(...roles)) {`, 'module guard location');
  s=s.replaceAll('to="/" replace', 'to={safeLandingPath(modules, user)} replace');
  return s;
});

patch('frontend/src/layouts/AppLayout.jsx', s => {
  s = once(s, 'import { useAuth } from "../context/AuthContext";', 'import { useAuth } from "../context/AuthContext";\nimport { useModuleControls } from "../context/ModuleControlsContext";\nimport { moduleKeyForPath, safeLandingPath } from "../services/moduleControlsApi";', 'layout imports');
  s = once(s, '  const adminUser =\n    isAdminRole(user);', '  const adminUser =\n    isAdminRole(user);\n  const { modules } = useModuleControls();', 'layout user state');
  const start=s.indexOf('  const visiblePages =');
  const end=s.indexOf('  useEffect(() => {\n    document.documentElement.dataset.theme',start);
  if (start<0||end<0) throw new Error('Could not locate AppLayout nav filter boundaries.');
  s=s.slice(0,start)+`  const visiblePages = useMemo(() => {
    const filtered = sourcePages.filter((page) => {
      if (page.adminOnly && !adminUser) return false;
      const key = moduleKeyForPath(page.path);
      return !key || modules[key] !== false;
    });
    if (user?.role === "owner") {
      filtered.push({ title: "Module Control", path: "/private/modules" });
    }
    return filtered;
  }, [sourcePages, adminUser, modules, user?.role]);

  const dashboardHomePath = modules.home && adminUser && user?.role !== "owner"
    ? "/" : safeLandingPath(modules, user);

`+s.slice(end);
  s=s.replace('Tickets, Satisfaction, Global RMA,\n                Rush RMA and Social are being refreshed.', 'Enabled dashboard reports are being refreshed.');
  return s;
});

patch('frontend/src/components/Sidebar.jsx', s => {
  s=once(s,'import { useAuth } from "../context/AuthContext";', 'import { useAuth } from "../context/AuthContext";\nimport { useModuleControls } from "../context/ModuleControlsContext";\nimport { moduleKeyForPath } from "../services/moduleControlsApi";', 'sidebar import');
  s=once(s,'  const { user, hasPermission } = useAuth();', '  const { user, hasPermission } = useAuth();\n  const { modules } = useModuleControls();', 'sidebar state');
  s=once(s, '  const visibleItems = navItems.filter((item) =>\n    hasPermission(item.permission)\n  );', '  const visibleItems = navItems.filter((item) => {\n    const key = moduleKeyForPath(item.path);\n    return hasPermission(item.permission) && (!key || modules[key] !== false);\n  });\n  if (user?.role === "owner") visibleItems.push({ label: "Module Control", path: "/private/modules", icon: Shield, permission: "controls:manage" });', 'sidebar nav filtering');
  return s;
});

patch('frontend/src/pages/auth/LoginPage.jsx', s => {
  s=once(s, '  const { login, isAuthenticated } = useAuth();', '  const { login, isAuthenticated, user } = useAuth();', 'login state');
  s=once(s, '  if (isAuthenticated) return <Navigate to="/" replace />;', '  if (isAuthenticated) return <Navigate to={user?.role === "owner" ? "/private/modules" : "/"} replace />;', 'already logged in redirect');
  s=once(s, '      await login({\n        email: email.trim(),\n        password,\n      });\n\n      navigate("/", { replace: true });', '      const authenticatedUser = await login({\n        email: email.trim(),\n        password,\n      });\n\n      navigate(authenticatedUser?.role === "owner" ? "/private/modules" : "/", { replace: true });', 'owner login redirect');
  s=once(s, 'Ticket, RMA and satisfaction dashboards.', 'Ticket, RMA and reporting dashboards.', 'login descriptions');
  return s;
});

patch('frontend/src/services/autoSyncApi.js', s => {
  s=once(s, 'import {\n  syncTickets,\n} from "./ticketApi";', 'import {\n  syncTickets,\n} from "./ticketApi";\nimport { DEFAULT_MODULES, fetchModuleControls } from "./moduleControlsApi";', 'sync service imports');
  const p='  activeSyncPromise = (async () => {\n    const tasks = [';
  s=once(s,p,'  activeSyncPromise = (async () => {\n    let enabledFlags = DEFAULT_MODULES;\n    try { const data = await fetchModuleControls(); enabledFlags = { ...DEFAULT_MODULES, ...data.modules }; } catch { /* API guards remain authoritative */ }\n    const tasks = [', 'sync module flags');
  s=once(s, '    const settled =\n      await Promise.allSettled(\n        tasks.map((task) =>', '    const enabledTasks = tasks.filter((task) => enabledFlags[task.key] !== false);\n    const settled =\n      await Promise.allSettled(\n        enabledTasks.map((task) =>', 'sync enabled task list');
  s=once(s, '        const task =\n          tasks[index];', '        const task =\n          enabledTasks[index];', 'sync result indexing');
  return s;
});

patch('frontend/src/pages/dashboard/HomePage.jsx', s => {
  s=once(s, 'import { useAuth } from "../../context/AuthContext";', 'import { useAuth } from "../../context/AuthContext";\nimport { useModuleControls } from "../../context/ModuleControlsContext";', 'home imports');
  s=once(s, '  const { user } = useAuth();', '  const { user } = useAuth();\n  const { modules: moduleFlags } = useModuleControls();', 'home flags state');
  s=once(s, '        {modules.map((item) => {', `        {modules.filter(item => {
          const keys = { "Ticket Analytics":"tickets", "Satisfaction":"satisfaction", "Global RMA":"globalRma", "Rush RMA":"rushRma", "Social":"social", "Agent Performance":"agents", "Feature Requests":"featureRequests" };
          const key = keys[item.title];
          return !key || moduleFlags[key] !== false;
        }).map((item) => {`, 'home module cards');
  return s;
});
console.log('OWNER_MODULE_CONTROLS_PATCH_PASS');
