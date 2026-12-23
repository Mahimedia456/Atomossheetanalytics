# Atomos Owner Settings, 3 tabs: Modules, Charts, Values

Release: `ATOMOS_OWNER_SETTINGS_3TABS_V1`

## What changes

- Owner account's header now contains a single **Settings** link instead of separate Module Control and Chart Settings links.
- `/private/settings` has **Modules**, **Charts**, and **Values** tabs. Only `role=owner` may open them.
- The owner login opens `/private/settings?tab=modules`.
- Old `/private/modules` and `/private/charts` URLs redirect to their new tabs; existing controls are reused, not recreated.
- **Values** provides **Page Default**, **Top 10**, **Top 25**, **Top 50**, and **All Values** for each chart in the existing chart catalog, grouped by dashboard page. Values save to Redis. Only the owner may issue PUT requests.
- All logged-in users read the active value limits, refreshing on login, browser focus, and every 15 seconds. The Settings menu is hidden for regular Admin/Viewer accounts.
- When a value override is active, its report's Top dropdown is hidden from normal users; original page behavior is restored with Page Default.
- For report cards that already have a Top dropdown, the owner setting drives the existing `onLimitChange` state, preserving page chart data and full All values. For cards without their own limiter, Recharts input datasets are sliced in the shared ChartCard wrapper.
- Also includes the previously requested direct source bindings for Global RMA Status and RMA Type (plus the improved V2 chart selector adapter if V1 is still installed). Horizontal bars display white numerical values.

## Project scope

**Frontend files changed:**
- `src/context/ChartSettingsContext.jsx`
- `src/components/ChartCard.jsx`
- `src/components/SelectedChart.jsx` (only if V2 chart adapter is not installed)
- `src/pages/reports/rma/GlobalRmaPage.jsx` (only missing direct bindings)
- `src/App.jsx`
- `src/layouts/AppLayout.jsx`
- `src/pages/auth/LoginPage.jsx`
- `src/services/moduleControlsApi.js`

**Frontend files added:**
- `src/services/chartValueSettingsApi.js`
- `src/pages/private/OwnerSettingsPage.jsx`
- `src/pages/private/ValueSettingsPage.jsx`

**Backend files changed:**
- `src/routes/chartSettingsRoutes.js`

**Backend files added:**
- `src/services/chartValueSettingsService.js`

The installer does NOT modify the Google Sheet, report backend logic, existing data, .env files, or the existing frontend/dist build output. The chart limits are in a separate Redis hash key: `atomos:private-chart-values:v1`.

## Install

Extract the ZIP in the existing project root, for example `E:\Projects\atomos-zendesk-analytics`.

```powershell
$zip = "$env:USERPROFILE\Downloads\ATOMOS_OWNER_SETTINGS_3TABS_V1_SAFE.zip"
Expand-Archive -LiteralPath $zip -DestinationPath "E:\Projects\atomos-zendesk-analytics" -Force
cd E:\Projects\atomos-zendesk-analytics
Set-ExecutionPolicy -Scope Process Bypass -Force
.\APPLY-OWNER-SETTINGS-3TABS.ps1
```

This must print `ATOMOS_OWNER_SETTINGS_3TABS_BUILD_PASS` after verification.

If the frontend packages are not installed, run `npm install` in the `frontend` folder first. The installer intentionally does not force upgrade any dependencies.

## Push (only after PASS)

```powershell
cd E:\Projects\atomos-zendesk-analytics
git add backend/src/routes/chartSettingsRoutes.js backend/src/services/chartValueSettingsService.js frontend/src
# Check the staged list before committing:
git diff --cached --stat
git commit -m "feat: owner-only unified settings with persisted chart value limits"
git push origin main
```

Vercel should rebuild both existing backend (`atomos-reporting`) and frontend (`atomosreporting`) projects from the pushed commit. Verify both are READY.

## Live checks

1. Owner logs into `https://reportatomos.mahimediasolutions.com`, sees **Settings** in the header, opens `https://reportatomos.mahimediasolutions.com/private/settings`.
2. **Modules** tab can toggle Agent Performance, Satisfaction, etc. (the existing Redis-backed implementation).
3. **Charts** tab can switch the Global RMA Status and Type between Horizontal, Vertical, Pie, etc.
4. **Values** tab: set Global RMA `RMA by Status` to Top 25, then `All Values`. Confirm report shows the selected number of bars, without a public dropdown. Change to Page Default to restore the report's normal dropdown.
5. Check another chart on a second report page. Refresh both browser sessions to verify persistence.
6. Admin/Viewer users see the chart result but **no Settings** header item; entering `/private/settings` is blocked by the owner-only page.
7. `GET /api/chart-settings/values` is authenticated. `PUT /api/chart-settings/values` requires owner role via existing `requirePrivateOwner` middleware.

Upstash is already connected on your Vercel backend, so no new environment variables should be needed.

## Rollback

```powershell
cd E:\Projects\atomos-zendesk-analytics
.\ROLLBACK-OWNER-SETTINGS-3TABS.ps1
```

The latest successful backup is selected by default. If files were manually edited after apply, the rollback refuses to overwrite them unless `-Force` is explicitly provided, so back up those edits first. The original versions of all affected files are saved under `ATOMOS-OWNER-SETTINGS-BACKUPS/<timestamp-id>` with SHA256 hashes. On an apply/build failure, the installer automatically restores the original files, including removing files which did not previously exist.

## Validation disclosure

- Node backend syntax and TS-based JSX parsing: PASSED in an isolated project fixture.
- Redis mock persistence tests for Top 10 / 25 / 50 / All, resets and atomic HSET: PASSED.
- Reapply and rollback (including newly created files): PASSED.
- Full project Vite production build on user's Windows installation, authenticated browser test, and live production deployment are **not yet verified** and must be checked when applying/pushing.

Never commit backup directories, local secrets, `.env`, Redis token, or generated `dist` accidentally. `.gitignore`/staging should exclude them.
