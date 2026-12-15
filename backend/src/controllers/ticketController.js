import {
  buildFilterOptions,
  buildTicketAnalytics,
  fetchTicketSheetData,
  filterTickets,
} from "../services/ticketSheetService.js";

let ticketCache = {
  rows: [],
  syncedAt: null,
  source: "none",
  message: "",
};

let activeTicketSyncPromise = null;

async function refreshTicketCache() {
  if (activeTicketSyncPromise) {
    return activeTicketSyncPromise;
  }

  activeTicketSyncPromise = (async () => {
    const result = await fetchTicketSheetData();

    ticketCache = {
      rows: result.rows || [],
      syncedAt: new Date().toISOString(),
      source: result.source || "google_sheet",
      message: result.message || "",
    };

    return ticketCache;
  })();

  try {
    return await activeTicketSyncPromise;
  } finally {
    activeTicketSyncPromise = null;
  }
}

function getRequestedLimit(value, fallback = 3000) {
  const parsed = Number(value);

  if (!Number.isFinite(parsed) || parsed <= 0) {
    return fallback;
  }

  return Math.min(parsed, 30000);
}

export async function syncTickets(req, res) {
  try {
    const cache = await refreshTicketCache();

    return res.json({
      ok: true,
      message: cache.message,
      source: cache.source,
      total: cache.rows.length,
      syncedAt: cache.syncedAt,
    });
  } catch (error) {
    console.error("Ticket sheet sync error:", error);

    return res.status(500).json({
      ok: false,
      message: error.message || "Ticket sheet sync failed",
    });
  }
}

export async function getTicketReport(req, res) {
  try {
    if (!ticketCache.syncedAt || !ticketCache.rows.length) {
      await refreshTicketCache();
    }

    const filteredRows = filterTickets(ticketCache.rows, req.query);
    const limit = getRequestedLimit(req.query.limit, 3000);

    return res.json({
      ok: true,
      source: ticketCache.source,
      message: ticketCache.message,
      syncedAt: ticketCache.syncedAt,
      totalSourceRows: ticketCache.rows.length,
      total: filteredRows.length,
      analytics: buildTicketAnalytics(filteredRows),
      filters: buildFilterOptions(ticketCache.rows),
      rows: filteredRows.slice(0, limit),
      rowsLimited: filteredRows.length > limit,
    });
  } catch (error) {
    console.error("Ticket report error:", error);

    return res.status(500).json({
      ok: false,
      message: error.message || "Ticket report failed",
    });
  }
}

/* ATOMOS_FEATURE_FAULT_20261204_V1: Feature Request report shares the Ticket source cache. */
function classifyFeaturePriority(summary) {
  const text = String(summary || "");
  const match = text.match(/\b(?:high|medium|low|critical)\s*[- ]?priority\b|\bpriority\s*[:\-]?\s*(?:high|medium|low|critical)\b/i);
  if (!match) return "Not specified";
  if (/\b(high|critical)\b/i.test(match[0])) return "High";
  if (/\bmedium\b/i.test(match[0])) return "Medium";
  return "Low";
}

function counter(rows, key) {
  const counts = new Map();
  rows.forEach((row) => {
    const name = String(row[key] || "Unknown").trim() || "Unknown";
    counts.set(name, (counts.get(name) || 0) + 1);
  });
  return Array.from(counts.entries()).map(([name, value]) => ({ name, value }));
}

export async function getFeatureRequestReport(req, res) {
  try {
    if (!ticketCache.syncedAt) await refreshTicketCache();
    const dateFrom = String(req.query.dateFrom || "").trim();
    const dateTo = String(req.query.dateTo || "").trim();
    if ((dateFrom && !/^\d{4}-\d{2}-\d{2}$/.test(dateFrom)) ||
        (dateTo && !/^\d{4}-\d{2}-\d{2}$/.test(dateTo))) {
      return res.status(400).json({ ok: false, message: "Dates must use YYYY-MM-DD." });
    }
    if (dateFrom && dateTo && dateFrom > dateTo) {
      return res.status(400).json({ ok: false, message: "Date from cannot be after date to." });
    }
    const withSummary = ticketCache.rows.filter((row) =>
      String(row.featureRequestSummary || "").trim(),
    );
    /* ATOMOS_RUSH_FEATURE_FILTERS_V1: product-aware Feature Request filter */
    const product = String(req.query.product || '').trim();
    const products = Array.from(new Set(
      withSummary.flatMap((row) =>
        String(row.product || '').split(',').map((item) => item.trim()).filter(Boolean)
      )
    )).sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));
    const datedRows = filterTickets(withSummary, { fromDate: dateFrom, toDate: dateTo });
    const filtered = product
      ? datedRows.filter((row) => String(row.product || '').split(',')
          .some((name) => name.trim().toLowerCase() === product.toLowerCase()))
      : datedRows;
    const rows = filtered.map((row) => ({
      ticketNumber: row.ticketNumber,
      date: row.date,
      region: row.region,
      tse: row.tse,
      product: row.product,
      subject: row.subject,
      summary: String(row.featureRequestSummary || "").trim(),
      priority: classifyFeaturePriority(row.featureRequestSummary),
      monthKey: /^\d{4}-\d{2}/.test(row.date || "") ? row.date.slice(0, 7) : "Unknown",
    }));
    rows.sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const byPriority = counter(rows, "priority").sort((a, b) =>
      ["High", "Medium", "Low", "Not specified"].indexOf(a.name) -
      ["High", "Medium", "Low", "Not specified"].indexOf(b.name),
    );
    const byMonth = counter(rows, "monthKey")
      .filter((item) => item.name !== "Unknown")
      .sort((a, b) => a.name.localeCompare(b.name));
    const byProduct = counter(rows, "product").sort((a, b) => b.value - a.value);
    const total = rows.length;
    const limit = getRequestedLimit(req.query.limit, 8000);
    res.json({
      ok: true, source: ticketCache.source, syncedAt: ticketCache.syncedAt,
      total, totalSourceRows: withSummary.length,
      analytics: {
        highPriority: rows.filter((row) => row.priority === "High").length,
        priorityUnspecified: rows.filter((row) => row.priority === "Not specified").length,
        byPriority, byMonth, byProduct,
      },
      filters: { products },
      rows: rows.slice(0, limit), rowsLimited: rows.length > limit,
    });
  } catch (error) {
    console.error("Feature Request report error:", error);
    res.status(500).json({ ok: false, message: error.message || "Feature Request report failed" });
  }
}
