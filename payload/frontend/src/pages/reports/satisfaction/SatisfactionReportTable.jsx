import { useEffect, useMemo, useState } from "react";
import { Frown, Smile, FilePenLine, Plus, RefreshCw, X, Save, Loader2 } from "lucide-react";

function cleanText(value) { return String(value ?? "").trim(); }
function normalizeRating(value) {
  const rating = cleanText(value).toLowerCase();
  if (["good", "positive", "satisfied", "very satisfied", "excellent", "4", "5"].includes(rating)) return "Good";
  if (["bad", "negative", "dissatisfied", "unsatisfied", "poor", "1", "2"].includes(rating)) return "Bad";
  if (rating === "offered") return "Offered";
  return cleanText(value) || "Unknown";
}
function ticketOf(row) { return cleanText(row.ticketId || row.ticket_id || row.ticketNumber); }
function dateOf(row) { return cleanText(row.date || row.updatedAt || row.createdAt || row.Date); }
function commentOf(row) { return cleanText(row.comments || row.comment); }
function categoryOf(row) { return cleanText(row.category); }
function internalNoteOf(row) { return String(row.internalNote ?? ""); }
function dateStamp(row) { return new Date(dateOf(row)).getTime() || 0; }
function RatingButton({label, count, active, onClick}) {
  return <button type="button" onClick={onClick} className={[
    "rounded-full border px-3 py-2 text-xs font-black transition",
    active ? "border-[#00dcc5] bg-[#00dcc5] text-black" : "border-zinc-700 bg-black text-zinc-300 hover:border-[#00dcc5]",
  ].join(" ")}>{label} ({count})</button>;
}

export default function SatisfactionReportTable({ title = "Customer Satisfaction Data", rows = [], onSaveInternalNote, onRefreshFromSheet }) {
  const [ratingFilter, setRatingFilter] = useState("All");
  const [selectedRow, setSelectedRow] = useState(null);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [savedNotes, setSavedNotes] = useState({});

  const allRows = useMemo(() => (Array.isArray(rows) ? rows : []).map(row => ({...row, normalizedRating: normalizeRating(row.rating)})).sort((a,b)=>dateStamp(b)-dateStamp(a)), [rows]);
  const counts = useMemo(() => allRows.reduce((acc,row) => { acc.All++; acc[row.normalizedRating] = (acc[row.normalizedRating]||0)+1; return acc; }, {All:0,Good:0,Bad:0,Offered:0,Unknown:0}),[allRows]);
  const visibleRows = useMemo(() => ratingFilter === "All" ? allRows : allRows.filter(row=>row.normalizedRating===ratingFilter), [allRows,ratingFilter]);
  const currentNote = (row) => Object.prototype.hasOwnProperty.call(savedNotes, `${row.sheetRowNumber}:${ticketOf(row)}`) ? savedNotes[`${row.sheetRowNumber}:${ticketOf(row)}`] : internalNoteOf(row);

  useEffect(() => { if (!selectedRow) return; const onKey = (event) => { if (event.key === "Escape" && !saving) setSelectedRow(null); }; window.addEventListener("keydown",onKey); return ()=>window.removeEventListener("keydown",onKey); }, [selectedRow,saving]);
  function openEditor(row) { setSelectedRow(row); setDraft(currentNote(row)); setError(""); setFeedback(""); }
  async function saveNote(event) {
    event.preventDefault();
    if (!selectedRow || !onSaveInternalNote) return;
    setSaving(true); setError("");
    try {
      const result = await onSaveInternalNote(selectedRow,draft, currentNote(selectedRow));
      const saved = String(result?.internalNote ?? draft);
      setSavedNotes(previous => ({...previous,[`${selectedRow.sheetRowNumber}:${ticketOf(selectedRow)}`]:saved}));
      setSelectedRow(null); setFeedback(`Internal Note saved to Google Sheet for ticket ${ticketOf(selectedRow)}.`);
    } catch (failure) {
      setError(failure?.response?.data?.message || failure?.message || "Could not save Internal Note.");
    } finally { setSaving(false); }
  }
  async function refreshFromSheet() {
    if (!onRefreshFromSheet || refreshing) return;
    setRefreshing(true); setError(""); setFeedback("");
    try { await onRefreshFromSheet(); setSavedNotes({}); setFeedback("Satisfaction notes refreshed from Google Sheet."); }
    catch(failure) { setError(failure?.response?.data?.message||failure?.message||"Could not refresh Google Sheet."); }
    finally { setRefreshing(false); }
  }
  return <>
    <section className="dashboard-card min-w-0 max-w-full overflow-hidden p-0">
      <div className="border-b border-zinc-800 p-5 lg:p-6">
        <div className="flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.22em] text-[#00dcc5]">Satisfaction Data</p>
            <h2 className="mt-2 break-words text-2xl font-black tracking-[-0.04em] text-white">{title}</h2>
            <p className="mt-2 break-words text-sm leading-6 text-zinc-500">Showing {visibleRows.length} from {allRows.length} satisfaction records. Latest responses first.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2" data-pdf-skip="true">
            {["All","Good","Bad",...(counts.Offered?["Offered"]:[]),...(counts.Unknown?["Unknown"]:[])].map(label=><RatingButton key={label} label={label} count={counts[label]} active={ratingFilter===label} onClick={()=>setRatingFilter(label)}/>)}
            <button type="button" onClick={refreshFromSheet} disabled={refreshing} className="inline-flex items-center gap-2 rounded-full border border-zinc-700 bg-black px-3 py-2 text-xs font-black text-zinc-300 hover:border-[#00dcc5] disabled:opacity-50"><RefreshCw size={14} className={refreshing?"animate-spin":""}/>Refresh from Sheet</button>
          </div>
        </div>
        {feedback ? <p className="mt-3 text-xs font-bold text-emerald-400">{feedback}</p> : null}
        {error && !selectedRow ? <p className="mt-3 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200">{error}</p> : null}
      </div>
      <div className="min-w-0 max-w-full overflow-x-auto">
        <table className="soft-table w-full min-w-[1040px] table-fixed">
          <colgroup><col className="w-[10%]"/><col className="w-[11%]"/><col className="w-[11%]"/><col className="w-[28%]"/><col className="w-[30%]"/><col className="w-[10%]"/></colgroup>
          <thead><tr><th className="px-2.5">Ticket ID</th><th className="px-2.5">Date</th><th className="px-2.5">Rating</th><th className="px-2.5">Comments</th><th className="px-2.5">Internal Note</th><th className="px-2.5">Category</th></tr></thead>
          <tbody>
            {!visibleRows.length ? <tr><td colSpan={6} className="py-12 text-center text-zinc-400">No matching satisfaction records found.</td></tr> : null}
            {visibleRows.map((row,index) => {
              const rating=row.normalizedRating, note=currentNote(row);
              return <tr key={`${ticketOf(row)}-${row.sheetRowNumber || index}`}>
                <td className="px-2.5 font-black text-white">{ticketOf(row)||"-"}</td>
                <td className="px-2.5 whitespace-nowrap font-bold text-zinc-300">{dateOf(row)||"-"}</td>
                <td className="px-2.5"><span className={["inline-flex min-w-[86px] items-center justify-center gap-2 rounded-full border px-2.5 py-2 text-xs font-black",rating==="Good"?"border-emerald-500/30 bg-emerald-500/10 text-emerald-400":rating==="Bad"?"border-red-500/30 bg-red-500/10 text-red-400":"border-zinc-700 bg-zinc-800/70 text-zinc-400"].join(" ")}>{rating==="Good"?<Smile size={16}/>:rating==="Bad"?<Frown size={16}/>:null}{rating}</span></td>
                <td className="px-2.5"><span className={["line-clamp-4 block whitespace-normal break-words font-semibold leading-6",rating==="Bad"?"text-red-400":"text-[#00dcc5]"].join(" ")}>{commentOf(row)||"-"}</span></td>
                <td className="px-2.5"><div className="flex min-w-0 items-start gap-2"><span className="line-clamp-4 min-w-0 flex-1 whitespace-pre-wrap break-words text-xs font-semibold leading-5 text-white">{note||<span className="text-zinc-600">No internal note</span>}</span><button data-pdf-skip="true" type="button" onClick={()=>openEditor(row)} disabled={!Number.isInteger(Number(row.sheetRowNumber)) || Number(row.sheetRowNumber)<2} className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#00dcc5]/40 bg-[#00dcc5]/10 px-2 py-1.5 text-[11px] font-black text-[#00dcc5] hover:bg-[#00dcc5]/20 disabled:opacity-30" aria-label={`${note?"Edit":"Add"} internal note for ticket ${ticketOf(row)}`}>{note?<FilePenLine size={13}/>:<Plus size={13}/>} {note?"Edit":"Add"}</button></div></td>
                <td className="px-2.5 font-semibold text-zinc-300">{categoryOf(row)||"-"}</td>
              </tr>;
            })}
          </tbody>
        </table>
      </div>
    </section>
    {selectedRow ? <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/85 px-4 py-6" role="presentation" onMouseDown={(e)=>{if(e.target===e.currentTarget&&!saving)setSelectedRow(null);}}>
      <section role="dialog" aria-modal="true" aria-labelledby="satisfaction-note-dialog-title" className="w-full max-w-2xl overflow-hidden rounded-[24px] border border-[#00dcc5]/30 bg-[#080808] shadow-2xl">
        <form onSubmit={saveNote}>
          <header className="flex items-start justify-between gap-4 border-b border-zinc-800 p-5"><div><p className="text-[10px] font-black uppercase tracking-[0.2em] text-[#00dcc5]">Satisfaction Internal Note</p><h2 id="satisfaction-note-dialog-title" className="mt-2 text-xl font-black text-white">{currentNote(selectedRow)?"Edit":"Add"} Internal Note</h2><p className="mt-1 text-xs text-zinc-400">Ticket #{ticketOf(selectedRow)} · {selectedRow.normalizedRating || normalizeRating(selectedRow.rating)}</p></div><button type="button" aria-label="Close note editor" onClick={()=>setSelectedRow(null)} disabled={saving} className="rounded-lg p-2 text-zinc-300 hover:bg-zinc-800 disabled:opacity-50"><X size={20}/></button></header>
          <div className="space-y-4 p-5"><div className="rounded-xl border border-zinc-800 bg-black p-3"><p className="text-[10px] font-black uppercase tracking-widest text-zinc-500">Customer Comment</p><p className="mt-2 max-h-32 overflow-y-auto whitespace-pre-wrap break-words text-sm leading-6 text-zinc-300">{commentOf(selectedRow)||"No comment provided."}</p></div><label className="block"><span className="mb-2 block text-xs font-bold text-white">Internal Note</span><textarea autoFocus value={draft} onChange={e=>setDraft(e.target.value)} rows={6} maxLength={10000} placeholder="Write an internal note..." className="w-full resize-y rounded-xl border border-zinc-700 bg-black p-3 text-sm leading-6 text-white outline-none focus:border-[#00dcc5]"/></label><div className="flex justify-between text-[11px] text-zinc-500"><span>Saving updates this ticket's Internal Note cell in Google Sheets.</span><span>{draft.length}/10000</span></div>{error?<p className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs font-bold text-red-200">{error}</p>:null}</div>
          <footer className="flex justify-end gap-3 border-t border-zinc-800 p-5"><button type="button" onClick={()=>setSelectedRow(null)} disabled={saving} className="rounded-xl border border-zinc-700 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">Cancel</button><button type="submit" disabled={saving || draft===currentNote(selectedRow)} className="inline-flex items-center gap-2 rounded-xl bg-[#00dcc5] px-5 py-2.5 text-sm font-black text-black disabled:opacity-50">{saving?<Loader2 size={16} className="animate-spin"/>:<Save size={16}/>}Save to Sheet</button></footer>
        </form>
      </section>
    </div> : null}
  </>;
}
