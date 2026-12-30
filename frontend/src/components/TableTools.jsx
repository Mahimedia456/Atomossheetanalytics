import { useState } from "react";
import { compareTableValues } from "../utils/tableSort";

export function useTableSort(rows, accessors = {}) {
  const [sort, setSort] = useState(null);
  const toggle = (key) => setSort(previous => ({ key, direction: previous?.key === key && previous.direction === "asc" ? "desc" : "asc" }));
  const sortedRows = sort ? [...rows].sort((a, b) => {
    const read = accessors[sort.key] || (row => row[sort.key]);
    return compareTableValues(read(a), read(b), sort.key, sort.direction);
  }) : rows;
  return { sortedRows, sort, toggle };
}

export function SortHeader({ field, sorting, children, ...props }) {
  const direction = sorting.sort?.key === field ? sorting.sort.direction : null;
  return <th {...props} aria-sort={direction === "asc" ? "ascending" : direction === "desc" ? "descending" : "none"}>
    <button type="button" onClick={() => sorting.toggle(field)} className="inline-flex items-center gap-1 text-inherit font-inherit text-left" title="Sort column">
      {children}<span aria-hidden="true" className="shrink-0 text-zinc-400">{direction === "asc" ? "↑" : direction === "desc" ? "↓" : "↕"}</span>
    </button>
  </th>;
}

export function isTicketColumn(column) {
  return /^ticket(?:id|number|no)?$/i.test(String(column.key).replace(/[^a-z]/gi, "")) || /^ticket\s*(?:id|number|#|\(HK\))?$/i.test(column.label || "");
}

export function TicketLink({ value }) {
  const text = String(value ?? "");
  if (!text.trim() || text.trim() === "-") return "-";
  // Only explicit numeric ticket references, not arbitrary numbers in prose.
  return text.split(/([#]?\d+)/g).map((part, index) => {
    const valid = /^#?\d+$/.test(part) && /^[\s#\d,;/|&\n]+$/.test(text);
    return valid ? <a key={index} href={`https://atomos.zendesk.com/agent/tickets/${part.replace(/^#/, "")}`} target="_blank" rel="noopener noreferrer" onClick={event => event.stopPropagation()} style={{ color: "#fff", textDecoration: "underline", textDecorationColor: "#fff" }}>{part}</a> : part;
  });
}
