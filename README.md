# ATOMOS PRIVATE OWNER MODULE CONTROLS V1

This is a safe source patch, not a live deployment. The baseline `frontend.zip` and `backend.zip` were inspected. The installer patches the user's **current** files; it does not replace the whole report pages, Google Sheet integrations, charts, or PDF exporter.

## Behavior

Private owner account: `aamir@atomos.com`. Only the account role `owner` can access the private `/private/modules` screen and update module flags. The owner account **does not appear** as a login suggestion or as an option for normal Admin and Viewer users. After signing in as the owner, navigate directly to the private control screen.

Modules:
- Home
- Tickets
- Feature Requests
- Global RMA
- Rush RMA
- Satisfaction
- Agent Performance
- Social

Initial flags: **Satisfaction OFF, Agent Performance OFF**, others ON. An owner can toggle flags later. Disabled modules disappear from the web header and sidebar and are blocked through direct report URLs and backend API endpoints, including Satisfaction AI. Auth and private control API always remain available.

## Install on Windows

1. Back up your project/repository as usual.
2. Extract the ZIP to `E:\atomos-zendesk-analytics` (the folder containing `frontend` and `backend`).
3. Run:

```powershell
cd E:\atomos-zendesk-analytics
Set-ExecutionPolicy -Scope Process Bypass -Force
.\RUN-OWNER-MODULE-CONTROLS.ps1
```

The installer backs up all source files it touches under `MODULE-CONTROLS-BACKUPS/<timestamp-id>/`, stages the edit in TEMP, checks backend syntax, then runs the frontend build **to a temporary output directory**. If validation fails, original files are restored. Existing `frontend/dist` is not touched.

## Owner account setup (required)

**For safety, the password supplied in chat is NOT written to the ZIP or JS source.** The backend has no user database; accounts are configured with backend environment variables. After successfully applying the patch:

```powershell
.\SETUP-OWNER-PASSWORD.ps1
```

Enter your chosen private owner password into the hidden prompt. The script prints a bcrypt hash. Configure the following backend environment variables in Vercel's **atomos-reporting backend project**, and in your local `backend/.env` for local testing:

```env
OWNER_EMAIL=aamir@atomos.com
OWNER_PASSWORD_HASH=<bcrypt-hash-from-setup-script>
```

Do not put the plaintext password in a frontend .env, Git, a zip file, or a PowerShell command history. Existing `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `VIEWER_EMAIL`, `VIEWER_PASSWORD` and `JWT_SECRET` stay unchanged.

### Persistent module settings on Vercel (required for enabling/disabling)

Vercel functions do not retain local JSON files or in-memory variables across requests. Connect an **Upstash Redis REST** database to the backend and set these two backend environment variables:

```env
UPSTASH_REDIS_REST_URL=https://your-redis-rest-url
UPSTASH_REDIS_REST_TOKEN=<secret-token>
```

The module control service uses Upstash REST `GET`/`SET`, without adding npm packages. The flags persist across Vercel instances and redeploys. Without Redis on production, all modules still load using the safe defaults, so **Satisfaction and Agents remain hidden**, but the owner cannot change the toggles until Redis is configured. Local development uses `backend/.atomos-module-controls.local.json` instead. Do not commit this JSON file.

Deploy the backend and frontend only after testing. Restart/redeploy the backend after changing its env variables. Log in with the owner account at the usual login page; no separate public account-picker appears.

## Manual rollback

```powershell
.\ROLLBACK-OWNER-MODULE-CONTROLS.ps1
```

It restores the latest successful backup after checking SHA256 hashes. It will refuse to overwrite newer source edits unless the `-Force` flag is intentionally passed (after manually preserving those edits).

## Optional Android/mobile navigation update

The backend API lock applies to mobile immediately after deployment, but **already-built Android APKs cannot change their tab bar code remotely**. To hide Satisfaction and other disabled tabs on the mobile app UI, optionally run:

```powershell
.\APPLY-OWNER-MOBILE-TABS.ps1
```

This updates only `apps/mobile/app/(tabs)/_layout.tsx`, backs it up, and runs TypeScript verification. You must **rebuild and install a new APK** for the new navigation to appear. Agent Performance was already hidden in mobile. The private owner controls page remains web-only.

## Validation and safety

- Existing Google Sheets, frontend report charts, RMA filters, PDF export utility, and account passwords are not changed by this patch.
- The private control screen never appears for non-owner accounts. Even a manually-entered owner URL is rejected by client and backend.
- Backend module middleware rejects disabled API endpoints with 404, independent of frontend visibility.
- Source syntax and local module storage checks were run against the supplied baseline. The actual Windows/Vite build and production deployment must be verified on the user's current project.
