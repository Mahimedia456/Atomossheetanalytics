import {
  getSheetsClient,
  getHeaders,
  sheetTabName,
  escapedTab,
  toText,
  tidy,
  columnLetter,
} from "./satisfactionInternalNoteWriteService.js";

/**
 * Updates ONLY Satisfaction!Agent on a single verified ticket row.
 * All source fields are re-read immediately before writing to avoid
 * incorrect ticket-to-agent assignment after a user edits or sorts the sheet.
 */
export async function writeSatisfactionAgent(input = {}) {
  const ticketId = tidy(input.ticketId);
  const sheetRowNumber = Number(input.sheetRowNumber);
  const agent = typeof input.agent === "string" ? input.agent.trim() : null;
  const expectedAgent = input.expectedAgent;
  const expectedComment = input.expectedComment;

  if (!ticketId || !Number.isSafeInteger(sheetRowNumber) || sheetRowNumber < 2 || sheetRowNumber > 150000) {
    const err = new Error("Invalid Satisfaction ticket or row number. Refresh the report.");
    err.status = 400;
    throw err;
  }
  if (agent === null || agent.length > 150 || typeof expectedAgent !== "string" || typeof expectedComment !== "string") {
    const err = new Error("Agent name must be text up to 150 characters. Refresh and retry.");
    err.status = 400;
    throw err;
  }
  const spreadsheetId = process.env.GOOGLE_SHEET_ID;
  if (!spreadsheetId) {
    const err = new Error("Google Sheet ID is not configured.");
    err.status = 503;
    throw err;
  }
  const sheets = getSheetsClient();
  const tab = sheetTabName();
  const headers = await getHeaders(sheets, spreadsheetId, tab);
  if (headers.agentColumn < 0) {
    const err = new Error('Satisfaction sheet is missing the "Agent" column. Refresh the Sheet before editing.');
    err.status = 409;
    throw err;
  }
  if (sheetRowNumber <= headers.headerRowNumber) {
    const err = new Error("Cannot change a header row.");
    err.status = 409;
    throw err;
  }
  const { data: before } = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `${escapedTab(tab)}!A${sheetRowNumber}:AZ${sheetRowNumber}`,
    valueRenderOption: "FORMATTED_VALUE",
  });
  const cells = before.values?.[0] || [];
  if (tidy(cells[headers.ticketColumn]) !== ticketId ||
      tidy(cells[headers.commentColumn]) !== tidy(expectedComment)) {
    const err = new Error("Ticket reference or comment changed in Google Sheets. Refresh before editing Agent.");
    err.status = 409;
    throw err;
  }
  if (toText(cells[headers.agentColumn]) !== expectedAgent) {
    const err = new Error("Agent was changed by another user or in the Sheet. Refresh before overwriting.");
    err.status = 409;
    throw err;
  }
  const targetCell = `${escapedTab(tab)}!${columnLetter(headers.agentColumn)}${sheetRowNumber}`;
  try {
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: targetCell,
      valueInputOption: "RAW",
      requestBody: { majorDimension: "ROWS", values: [[agent]] },
    });
  } catch (error) {
    const err = new Error(error?.response?.data?.error?.message || "Failed to save Agent in Google Sheets. Check Editor access.");
    err.status = error?.response?.status === 403 ? 503 : 502;
    throw err;
  }
  const { data: after } = await sheets.spreadsheets.values.get({
    spreadsheetId, range: targetCell, valueRenderOption: "FORMATTED_VALUE",
  });
  if (toText(after.values?.[0]?.[0]) !== agent) {
    const err = new Error("Agent save could not be verified. Refresh before trying again.");
    err.status = 502;
    throw err;
  }
  return { ticketId, sheetRowNumber, agent };
}
