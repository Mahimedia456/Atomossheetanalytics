import { apiClient } from "./apiClient";

export async function syncSatisfaction() {
  const { data } = await apiClient.post("/satisfaction/sync");
  return data;
}

export async function fetchSatisfactionReport(filters = {}) {
  const params = new URLSearchParams();

  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      params.append(key, value);
    }
  });

  const { data } = await apiClient.get(`/satisfaction?${params.toString()}`);
  return data;
}
export async function saveSatisfactionInternalNote(row, note, expectedNote = String(row.internalNote ?? "")) {
  const { data } = await apiClient.put("/satisfaction/internal-note", {
    ticketId: row.ticketId,
    sheetRowNumber: row.sheetRowNumber,
    note,
    expectedNote,
    expectedComment: row.comments ?? row.comment ?? "",
  });
  return data;
}

export async function saveSatisfactionAgent(row, agent, expectedAgent = String(row.agent ?? "")) {
  const { data } = await apiClient.put("/satisfaction/agent", {
    ticketId: row.ticketId,
    sheetRowNumber: row.sheetRowNumber,
    agent,
    expectedAgent,
    expectedComment: row.comments ?? row.comment ?? "",
  });
  return data;
}
// ATOMOS_SAT_AGENT_API_V1
