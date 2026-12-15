# ATOMOS Rush RMA Month + Feature Requests Product Filter

**Compatible with Feature Requests + HK/APAC + Fault Category V3.**

## Changes

1. Rush RMA **Month** options display January through December in calendar order, ignoring any non-month SKU (for example ATOMSUN009-E). The existing **Device Name/Product** selector stays separate. The backend filters malformed month options too. No source RMA data or analytics totals are altered.
2. Feature Requests page gets a **Product** dropdown (All Products + all distinct Ticket product names). Each selection filters the **existing date-filtered** Ticket feature request rows, KPI totals, monthly chart, priority chart, product chart, and records table **together**.
3. The product list is built from the full set of nonempty Feature Request Summary rows, not from the currently filtered subset, so options remain available when dates change.
4. Handles ticket rows with multiple products as distinct comma-separated items. Ignores blank product names. Original Google Sheet and all other modules are untouched.

## Files changed (only five)
- `frontend/src/pages/reports/rush-rma/RushRmaFilters.jsx`
- `backend/src/services/rmaSheetService.js`
- `frontend/src/pages/reports/feature-requests/FeatureRequestsPage.jsx`
- `frontend/src/services/featureRequestsApi.js`
- `backend/src/controllers/ticketController.js`

No complete report pages are overwritten with historical snapshots. All modifications are scoped to expected current source anchors.

## Install

Extract the ZIP directly into `E:\atomos-zendesk-analytics` (not `frontend`). Run in PowerShell:

```powershell
cd E:\atomos-zendesk-analytics
Set-ExecutionPolicy -Scope Process Bypass -Force
.\APPLY-RUSH-FEATURE-FILTERS.ps1
```

The installer takes an SHA256 backup under `ATOMOS-RUSH-FEATURE-BACKUPS/<timestamp-id>`, applies to temporary copies first, and only then updates your working source. It performs `node --check` and builds Vite **into a temporary folder** to preserve your existing `frontend/dist`. On failure after apply it restores original source, hash-verified.

## Rollback

```powershell
.\ROLLBACK-RUSH-FEATURE-FILTERS.ps1
```

By default it selects the latest successful snapshot; `-BackupName` specifies an older one. It refuses to overwrite any newer local edits without explicit `-Force`.

## After success

To publish, deploy the updated backend and rebuild/deploy the frontend through your normal workflow. The source-only installer does not alter already-deployed production data or run Google Sheet sync.

## Verification performed during preparation

- Static Node patch syntax: PASS.
- Staged dry run against the provided backend/frontend snapshots with V3 feature integration: PASS.
- Backend JS syntax checks after patch: PASS.
- Second patch run: no-op / idempotency PASS.

PowerShell execution and your actual Vite build will be verified by the installer on Windows. No claims of production/deployed verification.
