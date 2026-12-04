# Atomos Feature Requests + Fault Category Installer V3 (safe existing-file handling)

This replaces V2. **Do not delete existing Feature Requests files.** V2 blocked at `backend\src\routes\featureRequestRoutes.js` even when an earlier attempt had created compatible code. V3 backs up and stages **every existing file**, including any of the three new-feature paths, and preserves an existing compatible file instead of overwriting it.

## Install
Extract ZIP to `E:\atomos-zendesk-analytics` with overwrite enabled, then:

```powershell
cd E:\atomos-zendesk-analytics
Set-ExecutionPolicy -Scope Process Bypass -Force
.\RUN-FEATURE-FAULT-V3.ps1
```

Expected startup banner:
`ATOMOS FEATURE+FAULT INSTALLER V3 | Existing files respected | Safe Batch`

If a pre-existing feature file is incompatible with the batch's expected import/export interface, V3 will stop without modifying live sources. It will print the **specific conflicting file**; send that file to reconcile. It intentionally will not silently overwrite user code.

## Rollback

```powershell
cd E:\atomos-zendesk-analytics
.\ROLLBACK-FEATURE-FAULT-V3.ps1
```

The installer creates SHA256 backups, works in a temporary staging tree, checks backend JavaScript syntax, then performs a Vite production build to a **temporary directory** rather than replacing `frontend/dist`. On failure after commit, it restores existing files and deletes **only files that did not exist before this run**. Existing pre-patch feature files remain intact.

## What the batch does
- Feature Requests nav before Global RMA, date-wise analytics and table, using Ticket `Feature Request Summary with priority`.
- Exact `Fault Category` from USA, EMEA, HK, APAC RMA, not inference from note strings.
- HK/APAC region integration included, if not already applied.
- Google Sheet data untouched.

## Verification
Checked the patch generator and backend syntax against test source trees with both fresh and pre-existing Feature Requests files. Full Windows PowerShell execution and Vite build must run on your machine.
