const fs = require('node:fs');
const path = require('node:path');
const root = process.cwd();
const file = path.join(root, 'frontend/src/pages/private/ModuleControlsPage.jsx');
if (!fs.existsSync(file)) throw new Error('Missing owner controls page: frontend/src/pages/private/ModuleControlsPage.jsx');
let source = fs.readFileSync(file, 'utf8');
if (source.includes('ATOMOS_OWNER_TOGGLE_SWITCH_V2')) {
  console.log('OWNER_TOGGLE_SWITCH_ALREADY_APPLIED');
  process.exit(0);
}
if (!source.includes('useModuleControls()') || !source.includes('await update(key, !modules[key]);')) {
  throw new Error('Unexpected ModuleControlsPage structure. Source not changed; provide latest file for safe merge.');
}
const oldButton = `            <button type="button" onClick={() => toggle(key)} disabled={loading || Boolean(pending) || !storageReady} aria-label={\`\${modules[key] ? "Disable" : "Enable"} \${title}\`} aria-pressed={Boolean(modules[key])}
              className={\`inline-flex w-[108px] shrink-0 items-center justify-center gap-2 rounded-full border px-3 py-2.5 text-xs font-black transition disabled:opacity-40 \${modules[key] ? "border-[#00dcc5]/40 bg-[#00dcc5]/10 text-[#00dcc5]" : "border-zinc-700 bg-black text-zinc-400"}\`}>
              {pending === key ? <Loader2 size={13} className="animate-spin" /> : <LockKeyhole size={13} />}
              {modules[key] ? "Enabled" : "Disabled"}
            </button>`;
const newButton = `            <button
              type="button"
              role="switch"
              onClick={() => toggle(key)}
              disabled={loading || Boolean(pending) || !storageReady}
              aria-label={\`\${modules[key] ? "Disable" : "Enable"} \${title}\`}
              aria-checked={Boolean(modules[key])}
              title={!storageReady ? "Connect persistent storage to enable module switches" : \`\${modules[key] ? "Disable" : "Enable"} \${title}\`}
              className={\`inline-flex min-w-[145px] shrink-0 items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs font-black transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00dcc5] disabled:cursor-not-allowed disabled:opacity-45 \${modules[key] ? "border-[#00dcc5]/35 bg-[#00dcc5]/10 text-[#00dcc5]" : "border-zinc-700 bg-black text-zinc-400"}\`}
            >
              <span className={\`relative inline-block h-5 w-9 shrink-0 rounded-full transition-colors \${modules[key] ? "bg-[#00dcc5]" : "bg-zinc-700"}\`}>
                {pending === key ? (
                  <Loader2 size={14} className="absolute left-[11px] top-[3px] animate-spin text-black" />
                ) : (
                  <span className={\`absolute top-[2px] h-4 w-4 rounded-full bg-white shadow-sm transition-transform \${modules[key] ? "translate-x-[18px]" : "translate-x-[2px]"}\`} />
                )}
              </span>
              <span>{pending === key ? "Saving..." : modules[key] ? "ON" : "OFF"}</span>
            </button>`;
if (!source.includes(oldButton)) throw new Error('Expected V1 lock-button markup missing. Nothing changed.');
source=source.replace(oldButton,newButton);
// Remove lock icon import, unused after switch migration.
source=source.replace('LockKeyhole, ShieldCheck, RefreshCcw, Loader2', 'ShieldCheck, RefreshCcw, Loader2');
const anchor = `      {error ? <p className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-200">{error}</p> : null}`;
const banner = `      {!storageReady && !loading ? (
        <div role="alert" className="mb-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-100">
          <p className="font-black">Module switches need persistent storage.</p>
          <p className="mt-1 text-xs leading-6 text-amber-200/90">On the Vercel backend project, configure UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN for Production, redeploy the backend, then press Refresh. Until the storage connection is available the switches remain read-only, so changes cannot silently reset.</p>
        </div>
      ) : null}
`+anchor;
if (!source.includes(anchor)) throw new Error('V1 error banner anchor missing. Nothing changed.');
source=source.replace(anchor,banner);
source += '\n// ATOMOS_OWNER_TOGGLE_SWITCH_V2\n';
fs.writeFileSync(file,source);
console.log('OWNER_TOGGLE_SWITCH_V2_PATCHED');
