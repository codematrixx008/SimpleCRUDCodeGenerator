# AR-03 — Runtime-checked consolidation (4 December 2026)

**Current authoritative project:** `SmartOffice_AR03_20261204_RuntimeMerged_OpenHistoricalGates_Cumulative.zip`. Clean development package: `SmartOffice_AR03_20261204_RuntimeMerged_OpenHistoricalGates_CleanSource.zip`.

Merged the original complete AR-03 cumulative source with the returned Work Mode test updates. No production source, server, database, config or lockfile changes. Restored 90 files excluded from the Work Mode clean archive; historical records remain intact.

Work Mode **reported** 525 application + 50 BS automated checks, 91 focused mounted browser cases, 34 smoke builds, and successful client/library/API builds. The original execution logs and referenced detailed Work Mode report were not supplied; this consolidation validates archive integrity and source preservation, not an independent re-execution of those runtime results. Broad historical acceptance remains open.

Read `docs/verification/ar03-runtime-merge-20261204/AR03_Runtime_Merge_Report.md` and `docs/verification/ar03-runtime-merge-20261204/SmartOffice_Master_Verification_Checklist_AR03_TargetedRuntime_20261204.xlsx` (latest master workbook). Prior AR-03 activity/acceptance registers remain historical snapshots, not automatically promoted to Passed. Preserve all Pending Hold items and PM-01 V1; no permission enforcement introduced. The exact Work Mode README is archived alongside the merge report. Use only authorized disposable SQL/test accounts for runtime smoke tests.

All earlier checkpoint instructions below are historical.

---

# AR-03 — TSX-first and permission-ready identities (4 December 2026)

Latest source checkpoint: `SmartOffice_AR03_20261204_SourceImplemented_VisualAcceptanceOpen_Cumulative.zip`. 498 source/helper checks passed, eight suite loads blocked as on exact GR-03 parent. 42 isolated Chromium scenarios/504 measurements, legacy UI-22R 12 scenarios/36 measurements, 52 syntax checks, 59 section and 15 page/49 tab identities matched. Full build and mounted SQL/API/React acceptance remain open. Read `docs/architecture/AR03_Developer_Guide.md`, `docs/verification/ar03-20261204/AR03_Implementation_Report.md`, activity and acceptance registers. Remove retired files when patching, per deletion-aware manifest. Preserve PM-01 V1 locked Library document, all prior checkpoints, database/Server and existing security. Verify delivered integrity JSON; do not redo completed source work or claim production acceptance. Earlier checkpoint instructions below are historical.

---

# GR-03 — Shared Grid viewport retention (3 December 2026)

**Latest authoritative source checkpoint:** `SmartOffice_GR03_20261203_SourceImplemented_VisualAcceptanceOpen_Cumulative.zip`. 14 new GR-03 tests, 492 combined successful checks, eight dependency-blocked suites reproduced on exact UI-22R parent; four Chromium geometry fixtures restore record 1550 and both offsets. Full build and mounted browser/RTK/SQL acceptance OPEN. Existing authorized query cache and diagnostic no-row-cache policy unchanged. Read `docs/architecture/GR03_Developer_Guide.md` and `docs/verification/gr03-20261203/GR03_Implementation_Report.md`. Use integrity JSON. Preserve GR-02, UI-22R, DT-01 and all prior rules/Pending Hold. Earlier checkpoints below are historical.

---

# UI-22R — Reopened UI defects (3 December 2026)

**Latest authoritative checkpoint:** `SmartOffice_UI22R_20261203_SourceImplemented_VisualAcceptanceOpen_Cumulative.zip`. Exact GR-02 parent. Shared prerequisite duplicate removed structurally and compact Geography label selector corrected for BS lookup wrappers at all horizontal widths. Chromium CSS fixture 12 scenarios / 36 field measurements passed; 479 source/helper checks passed, eight missing-esbuild suite loads blocked; full build and actual mounted application acceptance remain open. Read `docs/architecture/UI22R_Developer_Guide.md` and `docs/verification/ui22r-20261203/UI22R_Implementation_Report.md`. Preserve GR-02, DT-01, all earlier corrections and Pending Hold; no server/database changes. Verify integrity JSON. Earlier checkpoint sections are historical.

---

# GR-02 — Shared Grid state management (3 December 2026)

**Latest authoritative source checkpoint:** `SmartOffice_GR02_20261203_SourceImplemented_VisualAcceptanceOpen_Cumulative.zip`. Approved GR-R01–GR-R10 source implementation; 429 application checks + 50 BS checks passed, including 12 new GR-02 tests; eight dependency-blocked suites also failed to load on exact DT-01 parent. Full typecheck/build and actual browser/API/SQL acceptance open. See `docs/architecture/GR02_Developer_Guide.md`, `docs/verification/gr02-20261203/GR02_Implementation_Report.md` and activity register. Verify delivered integrity JSON before use. Preserve DT-01, UI-22, UI-21B, UI-21, UI-20, DN-01 and all prior Pending Hold decisions. Previous checkpoint sections below are historical.

---

# DT-01 — Date/time label standardization (3 December 2026)

**Latest authoritative source checkpoint:** `SmartOffice_DT01_20261203_LabelStandardized_VisualAcceptanceOpen_Cumulative.zip`. Simple timestamp display captions implemented through existing localization and schema labels, 466 source/helper checks passed, eight dependency-blocked suites (same as UI-22 parent); full build and mounted acceptance open. Read `docs/architecture/DT01_Developer_Guide.md` and `docs/verification/dt01-20261203/DT01_Implementation_Report.md`. Existing formatter, UTC storage, API, business logic and SQL metadata unchanged. Approval required for text-typed Employee grid temporal metadata and raw Notification Management timestamps; Meeting Timezone corrections remain On Hold. Previous checkpoint sections below are historical.

---

# UI-22 — Shared Grid & Form Alignment (3 December 2026)

**Latest authoritative source checkpoint:** `SmartOffice_UI22_20261203_SourceImplemented_VisualAcceptanceOpen_Cumulative.zip`. UI-22 source corrections implemented; 49/49 targeted checks, 460 broader successful checks and three audits passed. Eight suite loads blocked by missing esbuild; full build/typecheck and actual browser acceptance remain open. Read `docs/architecture/UI22_Developer_Guide.md`, `docs/verification/ui22-20261203/UI22_Implementation_Report.md`, current master and evidence. Preserve all earlier runtime gates, security, UI-21B and Pending Hold. Previous checkpoint sections below are historical. Meeting Local At/Timezone proposed changes remain On Hold.

---

# UI-21B — Application-wide Create/Edit consistency (3 December 2026)

**Current authoritative checkpoint:** `SmartOffice_UI21B_20261203_SourceImplemented_VisualAcceptanceOpen_Cumulative.zip`. All six approved module corrections source implemented. 455 successful source/helper checks, eight dependency-blocked suites, nine TS syntax passes and three source audits. Native/build/visual acceptance open. Read `docs/architecture/UI21B_Developer_Guide.md` and `docs/verification/ui21b-20261203/` (95 activities, Master 360-case workbook, reports, continuation and evidence). Verify delivered integrity JSON; retain prior UI-21, UI-20, DN-01, AR-02 and Pending Hold. A01–A06 historical approval requests below are superseded. Do not blindly redo prior implementation.

---

# UI-21 — Create/Edit layout source checkpoint (3 December 2026)

**Authoritative continuation:** `SmartOffice_UI21_20261203_SourceImplemented_VisualAcceptanceOpen_Cumulative.zip`. Employee source changes implemented. 446 executed source/helper checks passed, eight esbuild-dependent suites blocked; three source audits passed. Native/build/visual acceptance open. Read `docs/architecture/UI21_Developer_Guide.md`, `docs/verification/ui21-20261203/` (reports, 130-case register, current master workbook and continuation). Preserve DN-01 and UI-20, previous AR-02 open gates, all Pending Hold and historical evidence. Other module findings A01–A06 require approval. Verify delivered integrity JSON. Historical checkpoints below are not current.

---

# DN-01 — Documents/Notes ADMIN access source checkpoint (3 December 2026)

**Current authoritative continuation:** `SmartOffice_DN01_20261203_SourceImplemented_RuntimeAcceptanceOpen_Cumulative.zip`. Scoped EMP Documents/Notes ADMIN access source implemented; shared owner validation, non-ADMIN rules, profile versions and other owner types retained. 97 source/pure contract checks and 3 audits passed; native/SQL/HTTP/browser acceptance OPEN. Read `docs/architecture/DN01_Developer_Guide.md` and `docs/verification/dn01-20261203/` (implementation, defect resolution, 57-case register, master checklist and continuation guide). Preserve UI-20 and AR-02 earlier open gates, all historical evidence and Pending Hold. Use delivered integrity JSON. All sections below are historical.

---

# UI-20 visual consistency — source implementation checkpoint (3 December 2026)

**Current authoritative continuation:** `SmartOffice_UI20_20261203_SourceImplemented_VisualAcceptanceOpen_Cumulative.zip`. Ten approved design decisions implemented at source; old UI reference selectively adapted, current architecture and protected source retained. Actual visual acceptance and production build remain open (dependency restore and browser environment blocked). Read `docs/architecture/UI20_Developer_Guide.md`, `docs/verification/ui20-visual-20261203/UI20_Implementation_Report.md`, `UI20_Comparison_Report.md`, `UI20_Activity_Register.csv`, `SmartOffice_Master_Verification_Checklist_UI20_20261203.xlsx` and `UI20_Development_Continuation.md` in that verification directory. Previous AR-02 browser gates remain open; do not restart architecture migration or promote historical tests. All below sections are historical snapshots.

---

# AR-02 source-rechecked continuation — 3 December 2026

**Current checkpoint:** `SmartOffice_AR02_20261203_SourceRechecked_OpenBrowserGates_Cumulative.zip`. Exact parent retrieved and CRC/SHA verified. 31 contract tests and three source audits passed; previous native/SQL/API evidence retained. Browser acceptance remains open, and native runtime could not be rerun in the current environment. No production source change; not production-certified. See `docs/verification/ar02-runtime-20261203/AR02_Final_Targeted_Runtime_Verification_Report_20261203.md`, current acceptance CSV, `SmartOffice_Master_Verification_Checklist_AR02_Runtime_20261203.xlsx` and `AR02_Development_Continuation_20261203.md`. Do not restart migration. Preserve all Pending Hold and previous upgrades.

All following sections are historical snapshots.

---

# AR-02 targeted runtime continuation — 2 December 2026

**Latest continuation:** `SmartOffice_AR02_20261202_RuntimeChecked_OpenBrowserGates_Cumulative.zip`. Native build/DI, targeted SQL and representative authenticated APIs have executed. Browser acceptance remains open; this is not runtime-certified or production-ready. Read `docs/verification/ar02-runtime-20261202/AR02_Final_Targeted_Runtime_Verification_Report_20261202.md`, current acceptance CSV, `SmartOffice_Master_Verification_Checklist_AR02_Runtime_20261202.xlsx` and `AR02_Development_Continuation_20261202.md`. Source migration is complete; do not restart it. Preserve all prior upgrades and Pending Hold.

All sections below this divider are historical snapshots. Their older “current” baseline labels and blockers are superseded by the runtime report above for the executed scope.

---

# AR-02 — Source migration candidate (2 December 2026)

**Current development baseline:** `SmartOffice_AR02_20261202_SourceCandidate_Cumulative.zip`. Owner explicitly approved deferring the intermediate runtime gate while completing source migration. All seven master-data workflows now use scoped owning transaction callbacks, public legacy IWriteSession/SqlWriteExecutor/Borrow/For removed; specialized provider-owned workflows remain through the internal adapter. All 18 Controller-to-Service routes retained. Native compilation, SQL and targeted runtime acceptance remain OPEN; not production-certified. Follow `docs/verification/ar02-source-20261202/AR02_Targeted_Runtime_Verification_Guide.md` and the current implementation report. Do not indiscriminately rerun unchanged UI. Older sections below are historical and superseded where they require the intermediate pilot gate. Keep external generator changes and permissions in Pending Hold.

---

# AR-02 — Controller-to-Service routing continuation (2026-12-02)

**Source checkpoint, not a completed release.** The Department owning DbExecutor pilot remains unchanged; all 18 originally identified controllers now route module data operations through their services at source level. 38 read methods added to 17 service implementations, including three new narrow read services. Repository bodies, SQL, transactions and legacy adapters remain unchanged from the pilot. The native .NET/SQL pilot gate remains blocked; do not migrate remaining transaction groups or deploy as a fully accepted release until it passes. See `docs/verification/ar02-service-routing-20261202/AR02_Service_Routing_Report.md`, `AR02_Acceptance_Cases.csv` and `SmartOffice_Master_Verification_Checklist_AR02_ServiceRouting.xlsx` in that directory. Prior GT-16 remains the pre-AR02 fallback. All earlier checkpoints below are historical.

---

# AR-02 — Department pilot development checkpoint (2026-12-02)

**Not a completed AR-02 release.** Exact parent baseline is LG-01 + NT-01 + GT-16. The Department source pilot and scoped owning DbExecutor API are implemented; the mandatory native .NET/SQL gate is blocked. Remaining module migrations and legacy retirement are deliberately not performed. Do not deploy this checkpoint or use it as a fully accepted baseline. Read `APPLICATION_SERVICE_DATABASE_RULES.md`, `docs/architecture/AR02_Developer_Guide.md`, the approved plan, `docs/verification/ar02-20261202/AR02_IMPLEMENTATION_REPORT.md` and the 360-row pilot master checklist. Preserve all previous upgrades and Pending Hold. Resume only after the documented pilot verification gate.

---

# SmartOffice — LG-01 + NT-01 + GT-16 source candidate (2026-12-02)

**Authoritative baseline: LG-01 + NT-01 + GT-16.** GT-16 standardizes Application Logs Message links using canonical GridId IsLink metadata and documents both custom cell renderers and schema links. Existing LG-01 logging and NT-01 notification presentation preserved. Guide: `docs/grids/Grid_Cell_Renderer_and_IsLink_Developer_Guide.md`. Latest workbook: `docs/verification/gt16-grid-record-links-20261202/SmartOffice_Master_Verification_Checklist_LG01_NT01_GT16.xlsx` (310 cases, one sheet, five columns). Report: `docs/verification/gt16-grid-record-links-20261202/GT16_IMPLEMENTATION_REPORT.md`. Runtime/build acceptance remains open; fresh SQL only, no migrations/PowerShell, permissions Pending Hold, GR-01/config cleanup deferred. Prior baseline sections below are historical.

# SmartOffice — merged LG-01 + NT-01 source candidate (2026-12-02)

**Historical merged baseline: LG-01 + NT-01**, using LG-01 cumulative as target and verified AC-01 as common ancestor. Retain LG-01 structured logging and NT-01 approved A.2 notification presentation. Historical branch reports are not merged runtime acceptance. Historical reusable checklist: `docs/verification/lg01-nt01-merge-20261202/SmartOffice_Master_Verification_Checklist_LG01_NT01.xlsx` (304 rows, one sheet, five columns). See `docs/verification/lg01-nt01-merge-20261202/MERGE_REPORT.md` and the living register. Fresh SQL only, no migrations/PowerShell; Permission Pending Hold; GR-01 and environment cleanup deferred.

## Mandatory reading before editing
Read `AGENTS.md`, `README.md`, all `APPLICATION_*_RULES.md` including `APPLICATION_LOGGING_RULES.md`, and `client/packages/my-bs-controls/BS_CONTROL_RULES.md`. Read `HANDOFF/DEVELOPMENT_CONTINUATION.md`, `HANDOFF/RECENT_DISCUSSIONS.md`, `HANDOFF/GENERATOR_REQUIREMENTS.md`, database setup/ownership rules, the AC-01, LG-01 and NT-01 implementation reports, merged report, workbook and living verification register. Use this merged candidate, not either historical branch. No source changes without the next approved requirement and sequential plan. Native build, SQL, browser and authenticated acceptance remain open.
