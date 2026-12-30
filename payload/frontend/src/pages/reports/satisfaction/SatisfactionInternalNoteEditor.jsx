import { useEffect, useState } from "react";
import { FilePenLine, Loader2, Save, X } from "lucide-react";

function valueOf(value) {
  return String(value ?? "");
}

export default function SatisfactionInternalNoteEditor({
  row,
  currentNote = "",
  onSave,
  onSaved,
  onClose,
}) {
  const [draft, setDraft] = useState(() => valueOf(currentNote));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    function handleEscape(event) {
      if (event.key === "Escape" && !saving) onClose?.();
    }
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [saving, onClose]);

  async function submit(event) {
    event.preventDefault();
    if (saving || !onSave || draft === valueOf(currentNote)) return;
    setSaving(true);
    setError("");
    try {
      const result = await onSave(row, draft, valueOf(currentNote));
      onSaved?.(result?.internalNote ?? draft);
    } catch (failure) {
      setError(
        failure?.response?.data?.message ||
          failure?.message ||
          "Unable to save Internal Note to Google Sheets.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center bg-black/85 px-4 py-6"
      role="presentation"
      data-html2canvas-ignore="true"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose?.();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="satisfaction-note-editor-title"
        className="w-full max-w-2xl overflow-hidden rounded-[24px] border border-[#00dcc5]/30 bg-[#080808] shadow-2xl"
      >
        <form onSubmit={submit}>
          <header className="flex items-start justify-between gap-4 border-b border-zinc-800 p-5">
            <div>
              <div className="flex items-center gap-2 text-[#00dcc5]">
                <FilePenLine size={16} />
                <p className="text-[10px] font-black uppercase tracking-[0.2em]">Satisfaction Internal Note</p>
              </div>
              <h2 id="satisfaction-note-editor-title" className="mt-2 text-xl font-black text-white">
                {currentNote ? "Edit" : "Add"} Internal Note
              </h2>
              <p className="mt-1 text-xs text-zinc-400">
                Ticket #{row.ticketId || "-"} · {row.rating || "Unknown"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onClose?.()}
              disabled={saving}
              aria-label="Close Internal Note editor"
              className="rounded-lg p-2 text-zinc-300 hover:bg-zinc-800 disabled:opacity-50"
            >
              <X size={20} />
            </button>
          </header>
          <div className="space-y-4 p-5">
            <div className="rounded-xl border border-zinc-800 bg-black p-3">
              <p className="text-[10px] font-black uppercase tracking-widest text-zinc-500">Customer Comment</p>
              <p className="mt-2 max-h-32 overflow-y-auto whitespace-pre-wrap break-words text-sm leading-6 text-zinc-300">
                {row.comments || row.comment || "No comment provided."}
              </p>
            </div>
            <label className="block">
              <span className="mb-2 block text-xs font-bold text-white">Internal Note</span>
              <textarea
                autoFocus
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                maxLength={10000}
                rows={6}
                placeholder="Write an internal note..."
                className="w-full resize-y rounded-xl border border-zinc-700 bg-black p-3 text-sm leading-6 text-white outline-none focus:border-[#00dcc5]"
              />
            </label>
            <div className="flex justify-between gap-2 text-[11px] text-zinc-500">
              <span>Only the selected ticket's Internal Note cell will be updated.</span>
              <span>{draft.length}/10000</span>
            </div>
            {error ? (
              <p role="alert" className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs font-bold text-red-200">
                {error}
              </p>
            ) : null}
          </div>
          <footer className="flex justify-end gap-3 border-t border-zinc-800 p-5">
            <button
              type="button"
              onClick={() => onClose?.()}
              disabled={saving}
              className="rounded-xl border border-zinc-700 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || draft === valueOf(currentNote)}
              className="inline-flex items-center gap-2 rounded-xl bg-[#00dcc5] px-5 py-2.5 text-sm font-black text-black disabled:opacity-50"
            >
              {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
              Save to Sheet
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}
