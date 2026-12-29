import { useEffect, useId, useState } from "react";
import { Loader2, Save, UserRound, X } from "lucide-react";

export default function SatisfactionAgentEditor({ row, currentAgent = "", availableAgents = [], onSave, onSaved, onClose }) {
  const [draft, setDraft] = useState(String(currentAgent ?? ""));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const listId = useId();

  useEffect(() => {
    function onKeyDown(event) { if (event.key === "Escape" && !saving) onClose?.(); }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [saving, onClose]);

  async function submit(event) {
    event.preventDefault();
    if (saving || typeof onSave !== "function") return;
    setSaving(true);
    setError("");
    try {
      const result = await onSave(row, draft.trim(), String(currentAgent ?? ""));
      if (!result?.ok) throw new Error("The Sheet did not confirm the save.");
      onSaved?.(result.agent);
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || "Could not save Agent.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div data-pdf-skip="true" className="fixed inset-0 z-[100] flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm" role="presentation">
      <section role="dialog" aria-modal="true" aria-label="Edit Satisfaction Agent" className="w-full max-w-lg overflow-hidden rounded-3xl border border-[#00dcc5]/35 bg-[#080808] shadow-2xl">
        <header className="flex items-start justify-between gap-4 border-b border-zinc-800 p-5 sm:p-6">
          <div>
            <p className="flex items-center gap-2 text-[11px] font-black uppercase tracking-[0.15em] text-[#00dcc5]"><UserRound size={17} /> Satisfaction Agent</p>
            <h2 className="mt-2 text-xl font-black text-white">Ticket #{row?.ticketId || "-"}</h2>
            <p className="mt-2 text-xs leading-5 text-zinc-400">Changes save to the Agent column in the same Google Sheet row.</p>
          </div>
          <button type="button" aria-label="Close Agent popup" disabled={saving} onClick={onClose} className="rounded-xl border border-zinc-700 p-2 text-zinc-300 hover:text-white disabled:opacity-50"><X size={18} /></button>
        </header>
        <form onSubmit={submit} className="space-y-5 p-5 sm:p-6">
          <label className="block text-xs font-black uppercase tracking-wider text-zinc-400" htmlFor="satisfaction-agent-input">Agent name</label>
          <input id="satisfaction-agent-input" list={listId} value={draft} onChange={event => setDraft(event.target.value)} maxLength={150} autoFocus autoComplete="off" className="w-full rounded-xl border border-zinc-700 bg-black px-4 py-3 text-sm font-bold text-white outline-none focus:border-[#00dcc5]" placeholder="Select or type an agent" />
          <datalist id={listId}>{availableAgents.map(agent => <option key={agent} value={agent} />)}</datalist>
          <p className="text-xs leading-5 text-zinc-500">Choose an existing TSE name or enter a name manually. To remove an assignment, clear this field and save.</p>
          {error ? <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm font-semibold text-red-200">{error}</p> : null}
          <footer className="flex flex-wrap justify-end gap-3 border-t border-zinc-800 pt-4">
            <button type="button" disabled={saving} onClick={onClose} className="rounded-xl border border-zinc-700 px-4 py-2.5 text-sm font-bold text-zinc-300">Cancel</button>
            <button type="submit" disabled={saving || draft.trim() === String(currentAgent ?? "")} className="inline-flex items-center gap-2 rounded-xl bg-[#00dcc5] px-5 py-2.5 text-sm font-black text-black disabled:opacity-40">{saving ? <Loader2 size={17} className="animate-spin" /> : <Save size={17} />} Save to Sheet</button>
          </footer>
        </form>
      </section>
    </div>
  );
}
