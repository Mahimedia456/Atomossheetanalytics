# ATOMOS Dashboard | Owner Graph Visibility V1

## Goal
Add a **fourth tab** to the existing owner-only Settings screen:

- Modules
- Charts
- Values
- **Graph Visibility** (NEW)

In Graph Visibility, the owner can independently turn any currently rendered report chart ON/OFF. OFF removes the complete `ChartCard` from all authenticated dashboards, and from the DOM captured by PDF export. ON restores the chart with its existing chart style, Top limit, report filters and source data. Other users cannot access owner settings or save visibility preferences.

## Scope and design

- Uses the **existing** `/private/settings?tab=visibility` page. No additional public navigation entry.
- Lists currently rendered charts grouped by Tickets, Feature Requests, Global RMA, Rush RMA, Satisfaction, Agent Performance and Social.
- Includes **Agent Satisfaction Performance** in Satisfaction.
- A `Date-wise Satisfaction` chart currently exists only inside a JSX comment in GitHub, so it is excluded from the ON/OFF list. The system does not claim it can display a chart that the report source does not render.
- Uses existing Upstash Redis REST env vars (`UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`, or `KV_REST_API_URL` and `KV_REST_API_TOKEN`). No new Vercel environment variable is needed.
- Redis hash `atomos:private-chart-visibility:v1`. Per-field HSET avoids overwriting unrelated visibility choices during concurrent updates.
- GET `/api/chart-settings/visibility`: authenticated users can read current visibility for rendering.
- PUT `/api/chart-settings/visibility`: authenticated private owner **only** can change visibility.
- Settings automatically refresh on existing 15-second polling and on browser focus. Owner toggles update immediately after a confirmed save.
- Source data, module switches, chart types, Top 10/25/50/All controls, satisfaction internal notes, agent editor, chart filters, Excel exports, authentication and API keys are untouched.

## 1. Install ZIP contents into your Windows project

Download `ATOMOS_OWNER_GRAPH_VISIBILITY_V1_SAFE.zip`, then in PowerShell 5.1:

```powershell
$zip = "$env:USERPROFILE\Downloads\ATOMOS_OWNER_GRAPH_VISIBILITY_V1_SAFE.zip"
Expand-Archive -LiteralPath $zip -DestinationPath "E:\Projects\atomos-zendesk-analytics" -Force
cd E:\Projects\atomos-zendesk-analytics
Set-ExecutionPolicy -Scope Process Bypass -Force
.\APPLY-GRAPH-VISIBILITY.ps1
```

Expected successful output:

```text
ATOMOS_GRAPH_VISIBILITY_BUILD_PASS
```

The installer stages changes, backs up exact originals including checksums, applies 7 verified files, runs `node --check` on backend files and executes the real frontend Vite production build (requires frontend `node_modules/vite`). If any stage fails, automatically restores the original source. It uses a space-free **relative** Vite output path so the earlier Windows `--outDir` quoting failure does not recur. `frontend/dist` is not overwritten by this validation.

## 2. Commit only the intended source files

```powershell
git add backend/src/services/chartVisibilityService.js backend/src/routes/chartSettingsRoutes.js frontend/src/services/chartVisibilityApi.js frontend/src/context/ChartSettingsContext.jsx frontend/src/components/ChartCard.jsx frontend/src/pages/private/ChartVisibilityPage.jsx frontend/src/pages/private/OwnerSettingsPage.jsx
git commit -m "feat: private owner chart visibility controls"
git push origin main
```

When Vercel has deployed both frontend and backend, sign in as the owner and open:

`https://reportatomos.mahimediasolutions.com/private/settings?tab=visibility`

Turn OFF one visible chart in Satisfaction or Global RMA, refresh the corresponding report (the card should be absent), then turn it ON again (the same chart should return). Check a Viewer or Admin account to verify the visibility choice applies without granting settings access. Export PDF after hiding a chart to confirm it is absent.

## 3. Manual rollback

```powershell
.\ROLLBACK-GRAPH-VISIBILITY.ps1
```

The rollback refuses to erase any source file modified since the patch was installed. Backups are stored in `ATOMOS-GRAPH-VISIBILITY-BACKUPS/` and are **not** meant to be staged in Git. Automatic rollback on installer failure is enabled.

## Verification and limitations

- Latest GitHub main code checked for 18 unique insertion anchors across 4 existing files.
- Isolated patch apply, repeat run, rollback and forced-build-failure rollback PASS.
- JSX/JS parser checks PASS.
- Redis HGETALL/HSET semantics and missing-storage safeguard tested with a mock client.
- Production Upstash environment variable names verified as present in Vercel backend.
- Full Vite build on your Windows machine, authenticated production browser behavior, and live Redis HSET are **not yet tested**. The installer verifies the Windows build before you push.

No service account key, tokens, passwords or secret environment values are included in this ZIP.
