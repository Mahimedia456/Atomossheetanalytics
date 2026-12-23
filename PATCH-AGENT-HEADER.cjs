const fs = require('node:fs');
const path = require('node:path');

const root = process.argv[2] || process.cwd();
const layoutPath = path.join(root, 'frontend', 'src', 'layouts', 'AppLayout.jsx');
const appPath = path.join(root, 'frontend', 'src', 'App.jsx');

function ensure(file, pattern, why) {
  if (!pattern.test(file)) throw new Error(why);
}

const layoutBefore = fs.readFileSync(layoutPath, 'utf8');
const appBefore = fs.readFileSync(appPath, 'utf8');
let layout = layoutBefore;
let app = appBefore;

// Add an Agent Performance link in the existing navigation order without
// touching the Satisfaction or Social navigation records.
if (!/title:\s*["']Agent Performance["']\s*,\s*path:\s*["']\/reports\/agents["']/.test(layout)) {
  const social = /(^[ \t]*\{\s*\n[ \t]*title:\s*["']Social["'],\s*\n[ \t]*path:\s*["']\/reports\/social["'],\s*\n[ \t]*\},)/m;
  ensure(layout, social, 'Cannot locate the Social header entry; no source changed.');
  layout = layout.replace(social, (original) => {
    const indent = (original.match(/^([ \t]*)\{/) || [,'  '])[1];
    return `${indent}{\n${indent}  title: "Agent Performance",\n${indent}  path: "/reports/agents",\n${indent}},\n${original}`;
  });
}

// Only show modules for which the authenticated user has permission.
// The existing moduleKeyForPath('/reports/agents') => 'agents' mapping
// automatically hides the link when the owner toggles agents off.
if (!/page\.permission\s*&&\s*!user\?\.permissions\?\.includes\(page\.permission\)/.test(layout)) {
  const marker = 'if (page.adminOnly && !adminUser) return false;';
  ensure(layout, /if \(page\.adminOnly && !adminUser\) return false;/, 'Could not find navigation permission filter; no source changed.');
  layout = layout.replace(marker, marker + '\n      if (page.permission && !user?.permissions?.includes(page.permission)) return false;');
}
layout = layout.replace(/(title:\s*["']Agent Performance["'],\s*\n[ \t]*path:\s*["']\/reports\/agents["'],)(?!\s*\n[ \t]*permission:)/, '$1\n    permission: "agents:view",');
if (layout !== layoutBefore) {
  // Existing visiblePages useMemo must react to user permission updates.
  layout = layout.replace('[sourcePages, adminUser, modules, user?.role]', '[sourcePages, adminUser, modules, user?.role, user?.permissions]');
}

// Route already has ProtectedRoute permission='agents:view' and the
// global owner module guard. Remove the unrelated admin-only constraint.
// This permits viewer accounts only when they have agents:view permission.
const oldAgentsRoute = /(<Route\s+path=["']\/reports\/agents["']\s+element=\{\s*<AdminOnlyRoute>\s*<ProtectedRoute permission=["']agents:view["']>\s*<AgentPerformancePage\s*\/>\s*<\/ProtectedRoute>\s*<\/AdminOnlyRoute>\s*\}\s*\/>)/m;
if (oldAgentsRoute.test(app)) {
  app = app.replace(oldAgentsRoute, `<Route
          path="/reports/agents"
          element={
            <ProtectedRoute permission="agents:view">
              <AgentPerformancePage />
            </ProtectedRoute>
          }
        />`);
} else {
  ensure(app, /<Route\s+path=["']\/reports\/agents["']/m, 'Agent route absent in App.jsx; no source changed.');
  ensure(app, /<ProtectedRoute permission=["']agents:view["']>/, 'Agent route does not have agents:view protection; refusing to continue.');
}

// Ensure route visibility is still locked by module state in ProtectedRoute,
// and that Agent Performance was added to header.
ensure(layout, /title:\s*["']Agent Performance["'][\s\S]{0,100}path:\s*["']\/reports\/agents["']/, 'Agent header entry missing after patch.');
ensure(layout, /moduleKeyForPath\(page\.path\)/, 'Owner module visibility filter missing from header.');
ensure(app, /<ProtectedRoute permission=["']agents:view["']>/, 'Agent permission guard missing.');

// Commit only when all validations have passed.
fs.writeFileSync(layoutPath, layout);
fs.writeFileSync(appPath, app);
console.log('ATOMOS_AGENT_HEADER_TOGGLE_SOURCE_PASS');
console.log('Agent Performance visible iff modules.agents !== false and agents:view permission exists.');
console.log('Direct URL retains module and permission guards; existing module controls unchanged.');
