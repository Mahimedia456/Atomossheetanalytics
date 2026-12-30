import { useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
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
  const SortIcon = direction === "asc" ? ArrowUp : direction === "desc" ? ArrowDown : ArrowUpDown;
  const sortLabel = direction === "asc"
    ? "Sorted ascending. Click to sort descending."
    : direction === "desc"
      ? "Sorted descending. Click to sort ascending."
      : "Sort column ascending.";

  return <th {...props} aria-sort={direction === "asc" ? "ascending" : direction === "desc" ? "descending" : "none"}>
    <button
      type="button"
      onClick={() => sorting.toggle(field)}
      className="group inline-flex min-h-[28px] items-center gap-1.5 text-left font-inherit text-inherit transition-colors hover:text-white"
      title={sortLabel}
      aria-label={`${String(children)}. ${sortLabel}`}
    >
      <span>{children}</span>
      <span
        aria-hidden="true"
        className={[
          "inline-flex shrink-0 items-center justify-center rounded-md border p-0.5 transition-colors",
          direction
            ? "border-[#00dcc5]/35 bg-[#00dcc5]/10 text-[#00dcc5]"
            : "border-transparent text-zinc-500 group-hover:border-zinc-700 group-hover:bg-zinc-900 group-hover:text-[#00dcc5]",
        ].join(" ")}
      >
        <SortIcon size={13} strokeWidth={2.5} />
      </span>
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
    return valid ? (
      <a
        key={index}
        href={`https://atomos.zendesk.com/agent/tickets/${part.replace(/^#/, "")}`}
        target="_blank"
        rel="noopener noreferrer"
        onClick={event => event.stopPropagation()}
        className="font-semibold text-white underline decoration-white underline-offset-2 transition hover:text-white hover:decoration-white"
        style={{ color: "#fff", textDecorationColor: "#fff" }}
      >
        {part}
      </a>
    ) : part;
  });
}
