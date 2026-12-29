import { google } from "googleapis";

const SCOPES = ["https://www.googleapis.com/auth/spreadsheets"];

function sheetTabName() {
  return process.env.GOOGLE_SHEET_SATISFACTION_TAB || "Satisfaction";
}
function escapedTab(tab) {
  return `'${String(tab).replaceAll("'", "''")}'`;
}
function toText(value) {
  return String(value ?? "").replace(/\r\n/g, "\n");
}
function tidy(value) {
  return toText(value).replace(/\s+/g, " ").trim();
}
function columnLetter(index) {
  let num = index + 1;
  let result = "";
  while (num > 0) {
    num -= 1;
    result = String.fromCharCode(65 + (num % 26)) + result;
    num = Math.floor(num / 26);
  }
  return result;
}
function serviceAccountCredentials() {
  const raw = process.env.GOOGLE_SHEETS_SERVICE_ACCOUNT_JSON || "";
  const encoded = process.env.GOOGLE_SHEETS_SERVICE_ACCOUNT_BASE64 || "";
  if (!raw && !encoded) {
    const error = new Error("Google Sheet write access is not configured. Add GOOGLE_SHEETS_SERVICE_ACCOUNT_JSON to the backend Vercel environment and share the spreadsheet with its service-account email as Editor.");
    error.status = 503;
    throw error;
  }
  try {
    const credentials = JSON.parse(raw || Buffer.from(encoded, "base64").toString("utf8"));
    if (credentials.type !== "service_account" || !credentials.client_email || !credentials.private_key) {
      throw new Error("Invalid service account credential fields.");
    }
    return {
      ...credentials,
      private_key: credentials.private_key.replace(/\\n/g, "\n"),
    };
  } catch (_error) {
    const error = new Error("Google Sheet write credentials are invalid. Verify the backend service-account JSON.");
    error.status = 503;
    throw error;
  }
}

function getSheetsClient() {
  const credentials = serviceAccountCredentials();
  const auth = new google.auth.GoogleAuth({ credentials, scopes: SCOPES });
  return google.sheets({ version: "v4", auth });
}

async function getHeaders(sheets, spreadsheetId, tab) {
  const { data } = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `${escapedTab(tab)}!A1:AZ15`,
    valueRenderOption: "FORMATTED_VALUE",
  });
  for (let index = 0; index < (data.values || []).length; index += 1) {
    const headings = (data.values[index] || []).map((x) => tidy(x).toLowerCase());
    const ticketColumn = headings.indexOf("ticket id");
    const noteColumn = headings.indexOf("internal note");
    const commentColumn = headings.indexOf("comments");
    const agentColumn = headings.indexOf("agent");
    if (ticketColumn >= 0 && noteColumn >= 0 && commentColumn >= 0) {
      return { headerRowNumber: index + 1, ticketColumn, noteColumn, commentColumn, agentColumn };
    }
  }
  const error = new Error('Satisfaction sheet headers "Ticket ID", "Comments", and "Internal Note" were not found. No changes were made.');
  error.status = 409;
  throw error;
}

export async function writeSatisfactionInternalNote(input = {}) {
  const ticketId = tidy(input.ticketId);
  const sheetRowNumber = Number(input.sheetRowNumber);
  const note = toText(input.note);
  const expectedNote = input.expectedNote;
  const expectedComment = input.expectedComment;

  if (!ticketId || !Number.isSafeInteger(sheetRowNumber) || sheetRowNumber < 2 || sheetRowNumber > 150000) {
    const error = new Error("Invalid ticket reference or Sheet row. Refresh the report and try again.");
    error.status = 400;
    throw error;
  }
  if (typeof input.note !== "string" || note.length > 10000 || typeof expectedNote !== "string" || typeof expectedComment !== "string") {
    const error = new Error("Internal Note must be text (maximum 10,000 characters). Refresh the report and retry.");
    error.status = 400;
    throw error;
  }
  const spreadsheetId = process.env.GOOGLE_SHEET_ID;
  if (!spreadsheetId) {
    const error = new Error("Google Sheet ID is not configured.");
    error.status = 503;
    throw error;
  }

  const sheets = getSheetsClient();
  const tab = sheetTabName();
  const headers = await getHeaders(sheets, spreadsheetId, tab);
  if (sheetRowNumber <= headers.headerRowNumber) {
    const error = new Error("Selected row is a header. Refresh and try again.");
    error.status = 409;
    throw error;
  }

  // Read back the targeted source row immediately before writing.
  // A changed ticket ID or comment means the user must refresh rather than edit a wrong row.
  const { data: current } = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `${escapedTab(tab)}!A${sheetRowNumber}:AZ${sheetRowNumber}`,
    valueRenderOption: "FORMATTED_VALUE",
  });
  const cells = current.values?.[0] || [];
  if (tidy(cells[headers.ticketColumn]) !== ticketId || tidy(cells[headers.commentColumn]) !== tidy(expectedComment)) {
    const error = new Error("This ticket row changed in Google Sheets. Refresh the Satisfaction report before editing.");
    error.status = 409;
    throw error;
  }
  const currentNote = toText(cells[headers.noteColumn]);
  if (currentNote !== expectedNote) {
    const error = new Error("Internal Note was updated by another user or in Google Sheets. Refresh before overwriting it.");
    error.status = 409;
    throw error;
  }
  const targetCell = `${escapedTab(tab)}!${columnLetter(headers.noteColumn)}${sheetRowNumber}`;
  try {
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: targetCell,
      valueInputOption: "RAW",
      requestBody: { majorDimension: "ROWS", values: [[note]] },
    });
  } catch (error) {
    const failure = new Error(error?.response?.data?.error?.message || "Unable to save Internal Note to Google Sheets. Check Editor sharing permission.");
    failure.status = error?.response?.status === 403 ? 503 : 502;
    throw failure;
  }
  const { data: saved } = await sheets.spreadsheets.values.get({
    spreadsheetId, range: targetCell, valueRenderOption: "FORMATTED_VALUE",
  });
  if (toText(saved.values?.[0]?.[0]) !== note) {
    const error = new Error("Google Sheet write could not be verified. Refresh before trying again.");
    error.status = 502;
    throw error;
  }
  return { ticketId, sheetRowNumber, internalNote: note };
}

export { getSheetsClient, getHeaders, sheetTabName, escapedTab, tidy, toText, columnLetter };
// ATOMOS_SAT_AGENT_HELPERS_V1
