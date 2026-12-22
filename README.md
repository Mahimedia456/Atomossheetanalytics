# ATOMOS Global RMA: Source Action + RMA Status + RMA Type

This is a **scoped additive patch** for the existing Atomos dashboard, designed to apply **after** the prior Feature Requests / HK+APAC integration but also tested against the original USA/EMEA-only baseline.

## Verified Google Sheet structure (22 Dec 2026)
Source spreadsheet: `1AKGIxOir7zfGk4ipIcBu30WgzsvXGj_IHtUHF86EM4c`.

| Field | USA tab | EMEA tab | Mapping |
|---|---|---|---|
| Action | W | X | Exact text, no inferred categories |
| RMA Status | AF | AF | Exact text, no processed/order inference |
| RMA Type | R | S | Exact text (Regular, DTC, etc.) |

Actual populated values observed include `Replacement`, `Recieving Only`, `Send Direct replacement to him` for Action, `Completed` and multiple distinct `Pending ...` statuses for RMA Status, and `Regular`, `DTC`, `Trade In`, etc. for RMA Type. **Dropdown options are generated from the actual nonblank source values after sync**, not hardcoded.

**The above columns are read by header name**, so the USA/EMEA positional differences are safe. No cells in Google Sheets are changed.

## Changes
- `backend/src/services/globalRmaSheetService.js`: actionTaken remains exact source Action; rmaStatus uses actual USA/EMEA RMA Status; rmaType remains exact. Action, Status, Type chart datasets exclude empty values instead of inventing `Unknown` classes. Filter options are derived from actual values. Existing high-level replacement/repair totals remain calculated using the old categorization internally (without modifying the visible Action value).
- `frontend/src/pages/reports/rma/GlobalRmaFilters.jsx`: adds **RMA Type** filter alongside existing Action Taken and RMA Status filters.
- `frontend/src/pages/reports/rma/GlobalRmaPage.jsx`: wires RMA Type filter state and adds **RMA by Type** donut chart. Existing Action Taken and RMA by Status charts receive source-correct backend data.

**Explicitly outside scope:** Warranty Status, Rush RMA source tabs, existing PDF export, chart colors/tooltip styling, frontend tables, backend auth and `.env`.

**Why Rush RMA is untouched:** its current source tabs `US RMA` and `EMEA RMA` have Month/Product/stock movement columns, not Action, RMA Status, or RMA Type. Do not invent those values or mix the Global RMA records into Rush RMA.

HK/APAC do not have the exact `RMA Status` and `RMA Type` source fields requested for USA/EMEA, so they do not contribute synthetic values to those charts. Warranty Status mapping will be handled separately in the next batch.

## Installation (Windows)
Extract the ZIP **directly into** `E:\atomos-zendesk-analytics` (the folder containing both `backend` and `frontend`).

```powershell
cd E:\atomos-zendesk-analytics
Set-ExecutionPolicy -Scope Process Bypass -Force
.\APPLY-RMA-ACTION-STATUS-TYPE.ps1
```

Or bypass PowerShell wrappers:

```powershell
node .\INSTALL-RMA-ACTION-STATUS-TYPE.cjs
```

The installer makes a SHA256 snapshot under `.atomos-rma-action-backups/<id>/`, applies to isolated copies, runs synthetic source-data assertions, commits only three files, and verifies the project with an **isolated Vite build** (not `frontend/dist`). If build/check fails, it automatically restores the backed-up source files and verifies SHA256.

It does **not** deploy to production. After PASS, run your ordinary backend deployment and frontend build/push, then Sync Global RMA to refresh the backend cache.

## Rollback

```powershell
cd E:\atomos-zendesk-analytics
.\ROLLBACK-RMA-ACTION-STATUS-TYPE.ps1
```

Or:

```powershell
node .\ROLLBACK-RMA-ACTION-STATUS-TYPE.cjs
```

This restores the latest successful snapshot, **but refuses to overwrite files subsequently edited**. You may provide a specific snapshot ID when needed. `--force` is available in the Node rollback CLI only after separately backing up newer edits.

## Tests run before delivery
- Live Google Sheet metadata and USA/EMEA header reads: PASS.
- Source normalization, filters, and action/status/type analytics assertions: PASS on original baseline and HK/APAC-integrated simulation.
- JSX parser checks: PASS on both variations.
- Idempotent source patch: PASS.
- Node installer backup, reapply, and rollback tested against isolated source with a mock build command: PASS.
- Actual local Windows PowerShell run, real Vite production build, and remote production sync: **NOT yet verified**.
