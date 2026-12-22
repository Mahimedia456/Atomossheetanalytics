// Optional native-app navigation integration. The actual API lock is server-enforced.
const fs = require('node:fs');
const path = require('node:path');
const file = path.join(process.cwd(), 'apps/mobile/app/(tabs)/_layout.tsx');
if (!fs.existsSync(file)) throw new Error('Mobile tabs source not found. Run from E:\\atomos-zendesk-analytics');
let s = fs.readFileSync(file, 'utf8').replace(/\r\n/g,'\n');
const marker='ATOMOS_OWNER_MOBILE_MODULE_VISIBILITY_V1';
if (s.includes(marker)) { console.log('ALREADY_PATCHED'); process.exit(0); }
function once(old, newer, what){ if(!s.includes(old)) throw new Error('Mobile source anchor missing: '+what);s=s.replace(old,newer); }
once('import { Redirect, Tabs } from "expo-router";', 'import { Redirect, Tabs } from "expo-router";\nimport { useEffect, useState } from "react";\nimport { apiClient } from "@/services/apiClient";', 'Expo Router import');
once('  const { loading, isAuthenticated, user } = useAuth();', `  const { loading, isAuthenticated, user } = useAuth();
  const [moduleFlags, setModuleFlags] = useState({ tickets: true, satisfaction: false, globalRma: true, rushRma: true, social: true });
  useEffect(() => {
    if (!isAuthenticated) return;
    let live = true;
    async function check() {
      try {
        const response = await apiClient.get("/module-controls");
        if (live) setModuleFlags(current => ({ ...current, ...(response.data?.modules || {}) }));
      } catch { if (live) setModuleFlags(current => ({ ...current, satisfaction: false })); }
    }
    check();
    const timer = setInterval(check, 15000);
    return () => { live = false; clearInterval(timer); };
  }, [isAuthenticated]);`, 'auth state');
once('const canTickets = canAccessModule(user, "tickets");','const canTickets = canAccessModule(user, "tickets") && moduleFlags.tickets !== false;', 'Tickets flag');
once('const canSatisfaction = canAccessModule(user, "satisfaction");','const canSatisfaction = canAccessModule(user, "satisfaction") && moduleFlags.satisfaction !== false;', 'Satisfaction flag');
once('const canRma = canAccessModule(user, "globalRma") || canAccessModule(user, "rushRma");','const canRma = (canAccessModule(user, "globalRma") && moduleFlags.globalRma !== false) || (canAccessModule(user, "rushRma") && moduleFlags.rushRma !== false);','RMA flag');
once('const canSocial = canAccessModule(user, "social");','const canSocial = canAccessModule(user, "social") && moduleFlags.social !== false;', 'Social flag');
s += '\n// '+marker+'\n';
fs.writeFileSync(file,s);
console.log('MOBILE_MODULE_VISIBILITY_PATCH_PASS');
