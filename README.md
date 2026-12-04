# Atomos Global RMA: HK + APAC integration with safe rollback

**IMPORTANT: This is the new patch to use if you have not applied the old HK/APAC patches.** Do not apply the earlier ZIP first.

Spreadsheet: `1AKGIxOir7zfGk4ipIcBu30WgzsvXGj_IHtUHF86EM4c`
- HK: gid 1376188176. Title row 1, headers row 2. **No Region column**.
- APAC RMA: headers row 1.
- HK source region = HK, APAC RMA source region = APAC.
- USA and EMEA original source tabs preserved.

## Files in ZIP
- `PATCH-HK-APAC.cjs`: targeted backend/frontend integration.
- `APPLY-HK-APAC.ps1`: preflight, snapshot, patch, compile verification, automatic rollback on failure.
- `ROLLBACK-HK-APAC.ps1`: manual rollback, with SHA256 safety guards.
- `README.md`.

Only the following **four existing project files** may be modified by the patch:
1. `backend/src/services/globalRmaSheetService.js`
2. `backend/src/controllers/globalRmaController.js`
3. `frontend/src/pages/reports/rma/GlobalRmaPage.jsx`
4. `frontend/src/pages/reports/rma/GlobalRmaFilters.jsx`

## Apply
Extract to **`E:\atomos-zendesk-analytics`**, where `frontend` and `backend` already exist.

```powershell
cd E:\atomos-zendesk-analytics
Set-ExecutionPolicy -Scope Process Bypass -Force
.\APPLY-HK-APAC.ps1
```

### Safety mechanism
1. Save untouched copies of the four files under `HK-APAC-ROLLBACK/<timestamp-id>/` along with a SHA256 manifest.
2. Apply the Node patch to **separate temporary copies first**. If an anchor is missing, **real source is not changed**.
3. Verify staged backend/controller syntax; apply only if preflight succeeds and original hashes are unchanged.
4. Run backend syntax checks and `npm run build` with a **temporary output directory**, not the existing `frontend/dist`.
5. If verification fails after copying, restore all original source files and verify hashes.
6. If successful, preserve the backup to allow rollback at any time.

It does **not** alter the original Google Sheet and does not change database data or `.env` files.

## Manual rollback
From project root, run:

```powershell
.\ROLLBACK-HK-APAC.ps1
```

It automatically selects the latest *successful* backup. Alternatively, specify exact ID shown during apply:

```powershell
.\ROLLBACK-HK-APAC.ps1 -BackupName '20261204-143000-ab12cd34'
```

The script refuses to overwrite source edited *after the patch*. If intentional, inspect and back up those edits separately, then run `-Force`.

## After verification
The apply script builds only into a temporary directory so your current `frontend/dist` remains unchanged. To deploy, run the usual frontend build and backend deployment separately **after** reviewing the result. Then sync Global RMA.

**Verification:** The patch generator has been dry-run against the uploaded frontend/backend baseline, and both patched backend JS syntax checks passed. The PowerShell Windows execution, full frontend Vite build, deployed sync and final dashboard charts have not yet been run in the user's local environment.
