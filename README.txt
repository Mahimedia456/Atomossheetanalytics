ATOMOS TABLE UPDATE R01 - FINAL ARROW/LINK POLISH
Based on the uploaded ATOMOS_TABLE_UPDATE_R01(1).zip. Only changed frontend files are included.
Install from extracted folder:
powershell -NoProfile -ExecutionPolicy Bypass -File .\INSTALL-R01.ps1 -ProjectRoot "D:\YourAtomosProject"
Or copy frontend/src contents into existing frontend/src, merging folders.
Build: cd frontend; npm run build
View Summary is hidden in SatisfactionReportTable.jsx with SHOW_VIEW_SUMMARY = false. Set it to true later if requested.
Every included report table uses the shared sortable headers. Click any column heading to toggle ascending/descending order.
Sort indicators now use compact Lucide icons: neutral up/down, active teal up or down.
Dates assume DD/MM/YYYY when ambiguous. Trend sparkline column sorts by sum of displayed points; Trend arrow by Down/Flat/Up.
Ticket IDs in ticket columns are direct links to https://atomos.zendesk.com/agent/tickets/{id}; link text and underline stay white. Numeric references in comments are not auto-linked. Social and Rush RMA currently have no ticket column.
Validation: JS/JSX syntax parsed; comparator tests passed. Full Vite build/browser/PowerShell execution not performed because only src was supplied and runtime is Linux.
Rollback: use ROLLBACK-R01.ps1 with -ProjectRoot and -BackupPath printed by installer. Do not roll back after unrelated edits without reviewing them.
