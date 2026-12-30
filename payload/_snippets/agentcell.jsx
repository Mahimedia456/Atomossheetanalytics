                      <td className="px-2.5">
                        <div className="flex min-w-0 items-start gap-2">
                          <span className="min-w-0 flex-1 break-words text-xs font-bold leading-5 text-zinc-200">
                            {displayedAgent(row) || <span className="text-zinc-600">Unassigned</span>}
                          </span>
                          <button
                            type="button"
                            data-pdf-skip="true"
                            disabled={!Number.isSafeInteger(Number(row.sheetRowNumber)) || Number(row.sheetRowNumber) < 2}
                            onClick={() => { setNoteError(""); setNoteFeedback(""); setAgentRow(row); }}
                            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#00dcc5]/40 bg-[#00dcc5]/10 px-2 py-1.5 text-[11px] font-black text-[#00dcc5] disabled:opacity-30"
                            aria-label={`${displayedAgent(row) ? "Edit" : "Add"} Agent for ticket ${getTicketId(row)}`}
                          >
                            {displayedAgent(row) ? <FilePenLine size={13}/> : <Plus size={13}/>}
                            {displayedAgent(row) ? "Edit" : "Add"}
                          </button>
                        </div>
                      </td>

