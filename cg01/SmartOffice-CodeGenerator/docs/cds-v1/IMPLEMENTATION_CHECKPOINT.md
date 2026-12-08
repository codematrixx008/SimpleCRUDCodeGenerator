# CDS-V1 — merged Codex UI changes and compact design system

Date: 2026-12-04. Baseline: SmartOffice_BPO_V1_Final_Updated_20261204.zip (SHA-256 5af6b7c17df7b309ff9291ad7c8eb95e1562246a1672cf3998921baa0044441e; CRC and all 2,782 manifest entries verified).

## Merge
App.zip contains 63 source-relative files: 56 match the baseline, 5 changed, 2 added. Merge the five changed files and two new TreeView files into src/. The supplied WorkspaceRollbackService(2).cs is copied unchanged, preserving the CS0136 fix. No other backend files changed.

## UI changes
Existing app.css token system reused: Segoe UI/Arial; 13px body, 12px secondary, 14px dialog title, 16px page title; 23px tree rows, 26px controls/grid target, 32px toolbar, 16px icons, 13px Consolas code. Shared semantic light/dark tokens and compact common chrome. Removed viewport-proportional zoom from chrome, retaining prior scaling on canvas tab control and original canvas-specific typography. Canvas available viewport may change; persisted geometry and designer code are untouched. Codex TreeView shared by Designs, UI Structure, DbColumn, FileExplorer. File search expands matching paths, and SQL icon retained. Generate Project uses compact title and target bars, maximize/restore, actual inventory summary, reused source/diff, pointer and keyboard splitter, collapsible diagnostics, fixed Apply footer, existing review actions. Other review hosts retain maximize functionality.

## Executed verification
- All 143 TS/TSX source files syntax parse (TypeScript transpile diagnostics).
- Targeted strict TypeScript test with external declaration doubles; actual Modal, TreeView and Icon contracts.
- Actual React components rendered in Chromium with mock API, both themes: measured 13px and 23px row, chrome zoom 1 at 1.4 desktop scale, expand/select/search, DbColumn select/add, generation ready/preview, new/modified source, approval gating, keyboard and pointer splitter, diagnostics collapse, maximize/restore, close; no Apply requests and no page errors.
- Focused checks: test-fresh-model-preview, test-saved-pages-ui, test-bpo-api, test-bpo-bootstrap-ui, test-designer-layout, test-designer-document, test-saved-pages-navigation, test-generation-diff, test-f04-setup-ui, test-generation-source, test-designer-source, test-bpo-closeout, test-base-project-line-endings. Updated old DOM-specific assertions to shared TreeView adapter contract; did not remove original approval or persistence checks.
- Native full dependency build not verified: isolated offline npm ci returned ENOTCACHED (yocto-queue). .NET and SQL runtime not executed. Browser harness tests fixtures, not live SQL, generation or complete dashboard/Designer canvas workflow. Windows Segoe UI exact font rendering requires local verification. Global compact tokens applied, but exhaustive per-screen visual acceptance remains open.
- AR03 BaseProject, generation templates, database scripts and other backend files unchanged against final BPO baseline. No metadata or generated Real Project changes.

Browser harness: scripts/cds-offline-browser-build.cjs and scripts/test-cds-offline-browser.py (optional local React bundle / Chromium test tools; not required to run the application). No intermediate ZIP created.
