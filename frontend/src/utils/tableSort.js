const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
const missing = v => v == null || String(v).trim() === "" || String(v).trim() === "-";
function dateValue(v) {
  const s = String(v).trim();
  const match = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (match) {
    let [, d, m, y] = match.map(Number);
    if (m > 12 && d <= 12) [d, m] = [m, d];
    if (y < 100) y += 2000;
    const date = new Date(y, m - 1, d);
    return date.getMonth() === m - 1 && date.getDate() === d ? date.getTime() : NaN;
  }
  return /[a-z]|[-/]/i.test(s) ? Date.parse(s) : NaN;
}
export function compareTableValues(a, b, key, direction = "asc") {
  if (missing(a) || missing(b)) return Number(missing(a)) - Number(missing(b));
  let result;
  if (/date|month/i.test(key)) {
    const x = dateValue(a), y = dateValue(b);
    if (Number.isFinite(x) && Number.isFinite(y)) result = x - y;
  }
  const numeric = v => /^#?[-+]?\d[\d,]*(?:\.\d+)?(?:\s*(?:%|min|hr))?$/.test(String(v).trim()) ? Number(String(v).replace(/[#,%]|\s*(?:min|hr)$/g, "")) : NaN;
  if (result === undefined) {
    const x = numeric(a), y = numeric(b);
    result = Number.isFinite(x) && Number.isFinite(y) ? x - y : collator.compare(String(a), String(b));
  }
  return direction === "desc" ? -result : result;
}
