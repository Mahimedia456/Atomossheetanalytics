import { useState } from "react";
import { Navigate } from "react-router-dom";
import { ShieldCheck, RefreshCcw, Loader2 } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useModuleControls } from "../../context/ModuleControlsContext";
import { safeLandingPath } from "../../services/moduleControlsApi";

const SECTIONS = [
  ["home", "Home", "Dashboard landing screen"],
  ["tickets", "Tickets", "Ticket analytics"],
  ["featureRequests", "Feature Requests", "Product and priority analytics"],
  ["globalRma", "Global RMA", "USA / EMEA / HK / APAC"],
  ["rushRma", "Rush RMA", "US and EMEA stock analytics"],
  ["satisfaction", "Satisfaction", "Customer satisfaction reports and AI"],
  ["satisfactionAgentPerformance", "Satisfaction Agent Performance Chart", "Show or hide the Good vs Bad chart within Satisfaction"],
  ["agents", "Agent Performance", "Agent performance analytics"],
  ["social", "Social", "Social insights and sentiment"],
];

export default function ModuleControlsPage() {
  const { user } = useAuth();
  const { modules, loading, error, storageReady, update, refresh } = useModuleControls();
  const [pending, setPending] = useState("");
  const [message, setMessage] = useState("");
  if (user?.role !== "owner") return <Navigate to={safeLandingPath(modules, user)} replace />;

  async function toggle(key) {
    setMessage("");
    setPending(key);
    try {
      await update(key, !modules[key]);
      setMessage("Module visibility updated for all accounts.");
    } catch (err) {
      setMessage(err?.response?.data?.message || err?.message || "Could not save setting.");
    } finally { setPending(""); }
  }

  return (
    <section className="mx-auto max-w-4xl pb-12">
      <div className="mb-6 rounded-[26px] border border-[#00dcc5]/30 bg-[#050505] p-6">
        <div className="flex items-center gap-3 text-[#00dcc5]"><ShieldCheck size={22} /><span className="text-[10px] font-black uppercase tracking-[0.22em]">Private owner access</span></div>
        <h1 className="mt-4 text-2xl font-black text-white sm:text-3xl">Module Control</h1>
        <p className="mt-2 text-sm text-zinc-400">Modules disabled here disappear from normal navigation and direct URLs are blocked. Only this owner account can change them.</p>
        <div className="mt-4 flex items-center justify-between gap-3">
          <span className={`text-xs font-bold ${storageReady ? "text-emerald-400" : "text-amber-400"}`}>
            {storageReady ? "Persistent controls ready" : "Persistent storage setup required on production"}
          </span>
          <button type="button" onClick={refresh} className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 px-3 py-2 text-xs font-bold text-white"><RefreshCcw size={14}/> Refresh</button>
        </div>
      </div>
      {!storageReady && !loading ? (
        <div role="alert" className="mb-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-100">
          <p className="font-black">Module switches need persistent storage.</p>
          <p className="mt-1 text-xs leading-6 text-amber-200/90">On the Vercel backend project, configure UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN for Production, redeploy the backend, then press Refresh. Until the storage connection is available the switches remain read-only, so changes cannot silently reset.</p>
        </div>
      ) : null}
      {error ? <p className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-200">{error}</p> : null}
      {message ? <p className="mb-4 rounded-xl border border-zinc-700 bg-zinc-950 p-3 text-sm text-zinc-200">{message}</p> : null}
      <div className="overflow-hidden rounded-[24px] border border-zinc-800 bg-[#050505]">
        {SECTIONS.map(([key, title, description], i) => (
          <div key={key} className={`flex items-center justify-between gap-4 p-4 sm:px-6 ${i ? "border-t border-zinc-800" : ""}`}>
            <div className="min-w-0"><h2 className="text-sm font-black text-white">{title}</h2><p className="mt-1 text-xs text-zinc-500">{description}</p></div>
            <button
              type="button"
              role="switch"
              onClick={() => toggle(key)}
              disabled={loading || Boolean(pending) || !storageReady}
              aria-label={`${modules[key] ? "Disable" : "Enable"} ${title}`}
              aria-checked={Boolean(modules[key])}
              title={!storageReady ? "Connect persistent storage to enable module switches" : `${modules[key] ? "Disable" : "Enable"} ${title}`}
              className={`inline-flex min-w-[145px] shrink-0 items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs font-black transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00dcc5] disabled:cursor-not-allowed disabled:opacity-45 ${modules[key] ? "border-[#00dcc5]/35 bg-[#00dcc5]/10 text-[#00dcc5]" : "border-zinc-700 bg-black text-zinc-400"}`}
            >
              <span className={`relative inline-block h-5 w-9 shrink-0 rounded-full transition-colors ${modules[key] ? "bg-[#00dcc5]" : "bg-zinc-700"}`}>
                {pending === key ? (
                  <Loader2 size={14} className="absolute left-[11px] top-[3px] animate-spin text-black" />
                ) : (
                  <span className={`absolute top-[2px] h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${modules[key] ? "translate-x-[18px]" : "translate-x-[2px]"}`} />
                )}
              </span>
              <span>{pending === key ? "Saving..." : modules[key] ? "ON" : "OFF"}</span>
            </button>
          </div>
        ))}
      </div>
      <p className="mt-4 text-xs text-zinc-500">These controls never appear on regular Admin or Viewer accounts. Existing signed-in users receive the change automatically on refresh or within 15 seconds.</p>
    </section>
  );
}

// ATOMOS_OWNER_TOGGLE_SWITCH_V2
// ATOMOS_SAT_AGENT_MODULE_PAGE_V1
