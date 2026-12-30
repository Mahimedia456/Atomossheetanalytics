ATOMOS TABLE UPDATE R01
Based on uploaded src.zip. Only changed frontend files included.
Install from extracted folder:
powershell -NoProfile -ExecutionPolicy Bypass -File .\INSTALL-R01.ps1 -ProjectRoot "D:\YourAtomosProject"
Or copy frontend/src contents into existing frontend/src, merging folders.
Build: cd frontend; npm run build
Restore summary: set SHOW_VIEW_SUMMARY = true in SatisfactionReportTable.jsx.
Sort arrows toggle ascending/descending. Default order preserved until clicked.
Dates assume DD/MM/YYYY when ambiguous. Trend sparkline column sorts by sum of displayed points; Trend arrow by Down/Flat/Up.
Ticket links are explicit numeric ticket fields, not numbers embedded in arbitrary comments. Social and Rush RMA currently have no ticket column.
Validation: JS/JSX syntax parsed; comparator tests passed. Full Vite build/browser/PowerShell execution not performed because only src was supplied and runtime is Linux.
Rollback: use ROLLBACK-R01.ps1 with -ProjectRoot and -BackupPath printed by installer. Do not roll back after unrelated edits without reviewing them.
