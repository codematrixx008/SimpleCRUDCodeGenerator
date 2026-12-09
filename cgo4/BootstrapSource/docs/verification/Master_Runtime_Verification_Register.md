# AR-03 — TSX-first and permission-ready identities (4 December 2026)

Latest source checkpoint: `SmartOffice_AR03_20261204_SourceImplemented_VisualAcceptanceOpen_Cumulative.zip`. 498 source/helper checks passed, eight suite loads blocked as on exact GR-03 parent. 42 isolated Chromium scenarios/504 measurements, legacy UI-22R 12 scenarios/36 measurements, 52 syntax checks, 59 section and 15 page/49 tab identities matched. Full build and mounted SQL/API/React acceptance remain open. Read `docs/architecture/AR03_Developer_Guide.md`, `docs/verification/ar03-20261204/AR03_Implementation_Report.md`, activity and acceptance registers. Remove retired files when patching, per deletion-aware manifest. Preserve PM-01 V1 locked Library document, all prior checkpoints, database/Server and existing security. Verify delivered integrity JSON; do not redo completed source work or claim production acceptance. Earlier checkpoint instructions below are historical.

---

# GR-03 — Shared Grid viewport retention (3 December 2026)

**Latest authoritative source checkpoint:** `SmartOffice_GR03_20261203_SourceImplemented_VisualAcceptanceOpen_Cumulative.zip`. 14 new GR-03 tests, 492 combined successful checks, eight dependency-blocked suites reproduced on exact UI-22R parent; four Chromium geometry fixtures restore record 1550 and both offsets. Full build and mounted browser/RTK/SQL acceptance OPEN. Existing authorized query cache and diagnostic no-row-cache policy unchanged. Read `docs/architecture/GR03_Developer_Guide.md` and `docs/verification/gr03-20261203/GR03_Implementation_Report.md`. Use integrity JSON. Preserve GR-02, UI-22R, DT-01 and all prior rules/Pending Hold. Earlier checkpoints below are historical.

---

# UI-22 — Shared Grid & Form Alignment (3 December 2026)

**Latest authoritative source checkpoint:** `SmartOffice_UI22_20261203_SourceImplemented_VisualAcceptanceOpen_Cumulative.zip`. UI-22 source corrections implemented; 49/49 targeted checks, 460 broader successful checks and three audits passed. Eight suite loads blocked by missing esbuild; full build/typecheck and actual browser acceptance remain open. Read `docs/architecture/UI22_Developer_Guide.md`, `docs/verification/ui22-20261203/UI22_Implementation_Report.md`, current master and evidence. Preserve all earlier runtime gates, security, UI-21B and Pending Hold. Previous checkpoint sections below are historical. Meeting Local At/Timezone proposed changes remain On Hold.

---

# UI-21B — Application-wide Create/Edit consistency (3 December 2026)

**Current authoritative checkpoint:** `SmartOffice_UI21B_20261203_SourceImplemented_VisualAcceptanceOpen_Cumulative.zip`. All six approved module corrections source implemented. 455 successful source/helper checks, eight dependency-blocked suites, nine TS syntax passes and three source audits. Native/build/visual acceptance open. Read `docs/architecture/UI21B_Developer_Guide.md` and `docs/verification/ui21b-20261203/` (95 activities, Master 360-case workbook, reports, continuation and evidence). Verify delivered integrity JSON; retain prior UI-21, UI-20, DN-01, AR-02 and Pending Hold. A01–A06 historical approval requests below are superseded. Do not blindly redo prior implementation.

---

## UI-21B gates

| Gate | Status | Evidence / closure |
|---|---|---|
| Source | Passed (source only) | 455 executed, 9 new; 8 suite loads blocked; 3 audits. |
| Full build | Blocked | Locked dependencies unavailable. |
| Browser/network | Blocked | T01–T27 and responsive verification unexecuted. |
| Protected source | Passed (hash) | 598 Server/Database files unchanged; UI-21 and BS library retained. |

# UI-21 — Create/Edit layout source checkpoint (3 December 2026)

**Authoritative continuation:** `SmartOffice_UI21_20261203_SourceImplemented_VisualAcceptanceOpen_Cumulative.zip`. Employee source changes implemented. 446 executed source/helper checks passed, eight esbuild-dependent suites blocked; three source audits passed. Native/build/visual acceptance open. Read `docs/architecture/UI21_Developer_Guide.md`, `docs/verification/ui21-20261203/` (reports, 130-case register, current master workbook and continuation). Preserve DN-01 and UI-20, previous AR-02 open gates, all Pending Hold and historical evidence. Other module findings A01–A06 require approval. Verify delivered integrity JSON. Historical checkpoints below are not current.

---

## UI-21 gates

| Gate | Status | Evidence / closure |
|---|---|---|
| UI21-SOURCE | Passed (source only) | 22 focused; 446 total distinct successful checks; three audits; syntax only. |
| UI21-AUDIT | Completed (source) | 15 primary, 2 embedded; A01–A06 pending approval. |
| UI21-BUILD | Blocked | Locked npm unavailable; typecheck/build/library not established. |
| UI21-BROWSER | Blocked | Actual T01–T25 and visual/network acceptance not executed. |
| UI21-SECURITY | Partial | DN-01 server and profile authorization retained; actual access and Save transitions open. |

See detailed activity register. Do not promote unrelated historical cases. Master remains 360 cases.

---

# DN-01 — Documents/Notes ADMIN access source checkpoint (3 December 2026)

**Current authoritative continuation:** `SmartOffice_DN01_20261203_SourceImplemented_RuntimeAcceptanceOpen_Cumulative.zip`. Scoped EMP Documents/Notes ADMIN access source implemented; shared owner validation, non-ADMIN rules, profile versions and other owner types retained. 97 source/pure contract checks and 3 audits passed; native/SQL/HTTP/browser acceptance OPEN. Read `docs/architecture/DN01_Developer_Guide.md` and `docs/verification/dn01-20261203/` (implementation, defect resolution, 57-case register, master checklist and continuation guide). Preserve UI-20 and AR-02 earlier open gates, all historical evidence and Pending Hold. Use delivered integrity JSON. All sections below are historical.

---

## DN-01 current gates

| Gate | Status | Evidence/closure |
|---|---|---|
| DN01-SOURCE | Passed (source only) | 97 checks, 3 audits, 3 TS syntax; no native compile |
| DN01-NATIVE | Blocked | No .NET SDK; run new C# smoke + native build |
| DN01-SQL-HTTP | Blocked | No SQL/API host; run disposable smoke and complete negative matrix |
| DN01-BROWSER | Blocked | No mounted host; real ADMIN/Employee tab acceptance remains open |

Current master rows 154, 211, 357, 358 reopened/updated for affected acceptance; earlier AR-02 evidence retained, do not rewrite history.

---

# UI-20 visual consistency — source implementation checkpoint (3 December 2026)

**Current authoritative continuation:** `SmartOffice_UI20_20261203_SourceImplemented_VisualAcceptanceOpen_Cumulative.zip`. Ten approved design decisions implemented at source; old UI reference selectively adapted, current architecture and protected source retained. Actual visual acceptance and production build remain open (dependency restore and browser environment blocked). Read `docs/architecture/UI20_Developer_Guide.md`, `docs/verification/ui20-visual-20261203/UI20_Implementation_Report.md`, `UI20_Comparison_Report.md`, `UI20_Activity_Register.csv`, `SmartOffice_Master_Verification_Checklist_UI20_20261203.xlsx` and `UI20_Development_Continuation.md` in that verification directory. Previous AR-02 browser gates remain open; do not restart architecture migration or promote historical tests. All below sections are historical snapshots.

## UI-20 reopened and new gates (stable IDs)

| Gate | Status | Evidence / closure |
|---|---|---|
| UI20-V01 | Passed (source audit only) | Seven new contracts and shared source protection inventory; full visual review separate. |
| UI20-V02 | Partial | Employee geometry/field order source checked, mounted visual acceptance open. |
| UI20-V03 | Partial | 15 DetailForms inventoried; browser verification not run. |
| UI20-V04 | Partial | BS library unchanged, applicable contract checks pass; mounted interactions open. |
| UI20-V05 | Blocked | Actual browser at all viewport/zoom sizes unavailable. |
| UI20-V06 | Partial | Account preference unit tests pass; rendered theme/size/dark mode open. |
| UI20-V07 | Partial | Search source/contracts pass; mounted behavior open. |
| UI20-V08 | Partial | Scroll owner source tests pass; actual scroll open. |
| UI20-V09 | Blocked | Locked npm restore unavailable; build dependency errors. |
| UI20-V10 | Partial | 173 passed, 2 suites blocked by missing esbuild (same parent failure). |
| UI20-V11 | Blocked | No actual browser or before/after screenshot. |
| UI20-V12 | Passed (source audit only) | Module, BS, SQL manifest and protected-source hash audit. |

AR2-T60/T62/T67/RT14 remain open. Reopen affected current client build/dependency and UI checks; preserve unrelated historical statuses. The UI20 detailed 129-activity register is separate from the fixed 360-case master.

---

# AR-02 source-rechecked continuation — 3 December 2026

**Current checkpoint:** `SmartOffice_AR02_20261203_SourceRechecked_OpenBrowserGates_Cumulative.zip`. Exact parent retrieved and CRC/SHA verified. 31 contract tests and three source audits passed; previous native/SQL/API evidence retained. Browser acceptance remains open, and native runtime could not be rerun in the current environment. No production source change; not production-certified. See `docs/verification/ar02-runtime-20261203/AR02_Final_Targeted_Runtime_Verification_Report_20261203.md`, current acceptance CSV, `SmartOffice_Master_Verification_Checklist_AR02_Runtime_20261203.xlsx` and `AR02_Development_Continuation_20261203.md`. Do not restart migration. Preserve all Pending Hold and previous upgrades.

All following sections are historical snapshots.

---

# AR-02 targeted runtime continuation — 2 December 2026

**Latest continuation:** `SmartOffice_AR02_20261202_RuntimeChecked_OpenBrowserGates_Cumulative.zip`. Native build/DI, targeted SQL and representative authenticated APIs have executed. Browser acceptance remains open; this is not runtime-certified or production-ready. Read `docs/verification/ar02-runtime-20261202/AR02_Final_Targeted_Runtime_Verification_Report_20261202.md`, current acceptance CSV, `SmartOffice_Master_Verification_Checklist_AR02_Runtime_20261202.xlsx` and `AR02_Development_Continuation_20261202.md`. Source migration is complete; do not restart it. Preserve all prior upgrades and Pending Hold.

All sections below this divider are historical snapshots. Their older “current” baseline labels and blockers are superseded by the runtime report above for the executed scope.

---

## Current focused evidence

AR-02 acceptance register: 64 Passed, 1 Partial, 2 Blocked, 3 Not run. These mix explicitly labelled source, build, native test, SQL and artifact gates; they are not 64 runtime-only test passes.

Native/API scope follows RT01–RT14 in the current report. Employee atomicity, critical gate, concurrent reference update, independent logging, provider export lifetime and preference rollback have real SQL evidence. Browser gate remains Partial/Blocked; historical 75-case rows below are retained without wholesale status promotion. Current workbook still has 360 unique cases, one sheet, five columns. Earlier SDK/SQL blockers in historical sections are superseded for the executed backend scope only.

# AR-02 — Source migration candidate (2 December 2026)

**Current development baseline:** `SmartOffice_AR02_20261202_SourceCandidate_Cumulative.zip`. Owner explicitly approved deferring the intermediate runtime gate while completing source migration. All seven master-data workflows now use scoped owning transaction callbacks, public legacy IWriteSession/SqlWriteExecutor/Borrow/For removed; specialized provider-owned workflows remain through the internal adapter. All 18 Controller-to-Service routes retained. Native compilation, SQL and targeted runtime acceptance remain OPEN; not production-certified. Follow `docs/verification/ar02-source-20261202/AR02_Targeted_Runtime_Verification_Guide.md` and the current implementation report. Do not indiscriminately rerun unchanged UI. Older sections below are historical and superseded where they require the intermediate pilot gate. Keep external generator changes and permissions in Pending Hold.

---

# Current checkpoint — AR-02 Controller-to-Service routing continuation, 2 December 2026

Source routing completed across all 18 identified controllers; 38 reads added in 17 services, no changes to existing persistence/transaction bodies. Native .NET/SQL gate still blocked, so AR-02 remaining transaction migrations and legacy removal remain pending. Full regression selection: 440 passed, 8 missing-esbuild startup blockers. See [report](ar02-service-routing-20261202/AR02_Service_Routing_Report.md), [70-case register](ar02-service-routing-20261202/AR02_Acceptance_Cases.csv) and [360-case master checklist](ar02-service-routing-20261202/SmartOffice_Master_Verification_Checklist_AR02_ServiceRouting.xlsx). Reopen affected native build/DI, CRUD, access, preview, export, logging and browser acceptance. Historical statuses remain historical. No new runtime acceptance.

---

# Current checkpoint — AR-02 Department pilot, 2 December 2026

Approved D01–D03; phases 1–4 source prepared, native compile/DI/SQL gate blocked (no SDK/sqlcmd, SDK endpoint DNS unavailable). Stop before phase 5 per approved plan; 17 controllers and six coordinated services still use legacy paths. 417 regression entries passed, eight missing-esbuild suites blocked, three architecture validators pass. No production certification. See [checkpoint report](ar02-20261202/AR02_IMPLEMENTATION_REPORT.md), [70-case register](ar02-20261202/AR02_Acceptance_Cases.csv) and [360-row workbook](ar02-20261202/SmartOffice_Master_Verification_Checklist_AR02_Pilot.xlsx). Reopen MR002–MR010, MR014, MR015, MR016 and affected dependent runtime gates. Preserve historical statuses; all other planned phases pending.

---

# Current change — UI-01–UI-13 regression corrections, 1 December 2026

Source corrections and rules integrated; 353 broad checks passed, eight suites blocked by missing esbuild, separate 12/12 BS script tests passed, 529/529 representative Chromium CSS geometry checks passed. All 13 issue entries and 22 scenario entries retain current live runtime acceptance open. Locked dependency restore failed; full semantic typecheck, builds and actual browser popup/keyboard runners not successful. See [report](ui-regression-20261201/Implementation_and_Verification.md), [issue register](ui-regression-20261201/UI13_Issue_Register.csv) and [acceptance register](ui-regression-20261201/UI13_Acceptance_Register.csv). Reopen affected current revision build, layout, control, popup, grid, search and browser acceptance gates. Historical gates and Pending Hold retained; no production certification.

# Current change — Module-wise verification Phase 7, 1 December 2026

Fresh audit against exact Phase 6 cumulative baseline: 345 Node passes, eight suite startup failures (missing esbuild), 17 module structure checks, 312 module source syntax parses, 572 TS/TSX BS compliance (zero violations), 141 SQL files validated. Offline npm restore blocked; no new native acceptance. [Phase 7 report](module-verification-phase7-20261201/Phase7_Verification_Report.md) and [25-module register](module-verification-phase7-20261201/Phase7_Module_Verification_Register.csv). Historical 75-row matrix and 739-row crosswalk retained. All pending/blocked gates and Pending Hold remain. No product source modified.

# Current change — Data Grid and Toolbar Phase 6, 1 December 2026

Input: `SmartOffice_FormsSections_Phase5_20261201_Cumulative.zip`. All 28 approved items reviewed, shared 27px header / 0px 9px footer, one-slot Lucide custom-search trigger, measured scrollable column popup, sort/filter/pin indicators and scoped keyboard behavior implemented. See [sequential plan](grid-toolbar-phase6-20261201/Sequential_Implementation_Plan.md), [report](grid-toolbar-phase6-20261201/Implementation_and_Verification.md), [28-task register](grid-toolbar-phase6-20261201/Phase6_Task_Register.csv) and [mandatory rules](../../APPLICATION_GRID_TOOLBAR_RULES.md). Final broad Node attempt 345 passed, eight suites blocked by missing esbuild; focused 9/9 included; Chromium representative CSS fixture 147/147; module/BS/SQL manifest checks passed. Locked npm restore blocked (ENOTCACHED), full typecheck/build and native React/SQL acceptance remain open. Reopen affected grid, toolbar, search, preview, keyboard and export runtime gates. Preserve all previous unresolved MR and permission Pending Hold entries. No new production acceptance.

# Current change — Forms & Sections Phase 5, 1 December 2026

Input: `SmartOffice_Navigation_Phase4_20261201_Cumulative.zip`. All 20 approved tasks audited; targeted layout, visibility and mounted validation reveal fixes applied without replacing existing `keepMounted` or page session architecture. See [implementation and verification](forms-sections-phase5-20261201/Implementation_and_Verification.md), [20-task register](forms-sections-phase5-20261201/Phase5_Task_Register.csv), and [mandatory rules](../../APPLICATION_FORM_SECTION_RULES.md). Broad Node attempt 328 passed, eight suites blocked by missing esbuild; final focused 71/71, Chromium static CSS/DOM fixture 75/75, module/BS/SQL audits passed. Full typecheck, React/library build and live authenticated form/section/scroll/validation gates remain open because locked dependency restoration failed. Preserve all prior outstanding MR and Pending Hold items. No new production acceptance.

# Current change — Navigation Phase 4, 1 December 2026

Input: `SmartOffice_BaseControls_Phase3_20261201_Cumulative.zip`. Approved S00–S11 / 18-item scope reviewed and source corrections applied. Explicit Global Search single-record eligible Detail navigation restored, independent Primary/Secondary overflow improved, responsive shell/sidebar/mobile corrections made. The prior list-only policy is superseded, but historical evidence remains intact. See [report](navigation-phase4-20261201/Implementation_and_Verification.md), [18-task register](navigation-phase4-20261201/Phase4_Task_Register.csv) and [mandatory rules](../../APPLICATION_NAVIGATION_RULES.md). Final Node attempt: 323 passed, eight suites blocked on missing esbuild; 86/86 static Chromium geometry assertions passed; module/BS/SQL checks passed. Dependency restore failed/incomplete; typecheck/build and full React/authenticated navigation, account, critical lock and per-module search acceptance remain open. Reopen current client build and relevant navigation/control/runtime gates; preserve all existing pending/blocked tasks and Pending Hold. No new production certification.

---

# Current change — Base Controls Phase 3, 1 December 2026

Input: `SmartOffice_BaseControls_Phase2_20261201_Cumulative.zip`. All 15 approved tasks addressed at source/review level within executable limits; **runtime acceptance remains open**. User confirmed immediate dropdown closure in their environment. Source fixes applied for dropdown/combobox events, keyboard and lifecycle, stale lookup/editor completion, form owner guard, multiple-file validation and overlay dismissal. Mandatory [BS Control Rules](../../client/packages/my-bs-controls/BS_CONTROL_RULES.md) linked from AGENTS.md. See [Implementation and verification](base-controls-phase3-20261201/Implementation_and_Verification.md) and [15-task register](base-controls-phase3-20261201/Phase3_Task_Register.csv). 118 selected source/pure/hook-double/contract tests passed. Module/BS/SQL audits passed. npm restore blocked (ENOTCACHED), build failed due missing dependencies, three actual React/validation suites blocked on esbuild. Reopen current-revision build/runtime MR003/MR004/MR006/MR043/MR044/MR046/MR047/MR050/MR063/MR064 and applicable control/form/overlay/application checks. No actual React browser verification or production acceptance claimed. Retain all earlier unresolved gates, permissions Pending Hold, approved theme and Phase 2 styling.

---

# Current change — Base Controls Phase 2, 1 December 2026

Input: `SmartOffice_OriginalReference_Theme_20261201_Cumulative.zip`. Approved original reference palette retained. All 20 tasks addressed in source review/implementation or retained existing behavior; remaining live acceptance tracked individually. **Production acceptance remains open.** See [Phase 2 report](base-controls-phase2-20261201/Implementation_and_Verification.md) and [20-task register](base-controls-phase2-20261201/Phase2_Task_Register.csv). 37 selected Node tests passed, 110/110 static Chromium computed-style assertions passed, application-wide module/BS and SQL manifest audits passed. Locked npm ci offline failed (ENOTCACHED); full React build failed due missing dependencies. No actual React browser acceptance claimed. Reopen MR003/MR004/MR006/MR050/MR064 current-revision build gates and relevant form/control/UI/account/scroll checks MR021/MR023/MR031/MR053/MR062/MR067; preserve every earlier open item and Pending Hold. Server/database and approved palette bytes unchanged. Historical entries below remain historical evidence, not certification of this revision.

---

# Current change — Theme Phase 1, 1 December 2026

Authoritative input: `SmartOffice_Database_Standardization_20261201.zip`. Phase 1 source corrections applied; **production acceptance remains open**. See [Phase 1 report](theme-regression-20261201/Implementation_and_Verification.md) and [15-task register](theme-regression-20261201/Phase1_Task_Register.csv). 36 targeted tests and 12 static Chromium CSS fixture checks passed. Module, BS and SQL manifest audits passed. Locked npm restore and full React build blocked by missing dependencies/registry DNS. Four screenshots are fixture-only, not live app evidence. Historical acceptance figures below describe earlier revisions, not current release certification. MR003/MR004/MR006/MR050/MR064 client gates require current-revision retest; MR021/MR023/MR031/MR053/MR062/MR067 UI and account checks remain open. All previous unresolved tasks and Pending Hold scope retained. Database and server byte-identical to exact input. See TH-01–TH-15 for actual outcomes and remaining gates.

---

# Current continuation acceptance — 1 December 2026

**Production acceptance remains open: 15 Passed, 50 Pending, 10 Blocked; zero confirmed unresolved product failures in the executed final scope.** The current source has three targeted fixes: CSV timestamp precision, bounded readiness during SQL outage, and large-PDF pagination. New complete MR closures: MR013, MR016 and MR064. Pending means the full original procedure is incomplete; it does not mean SQL is unavailable.

Authoritative current evidence: [readiness report](continuation-20261201/Production_Readiness_Report.md), [results](continuation-20261201/Automated_Test_Results.md), [75-row acceptance matrix](continuation-20261201/Master_Runtime_Acceptance_Matrix.csv), and [run guide](continuation-20261201/Run_Guide.md). All earlier sections below are retained as historical evidence. The older 12/53/10 summary is superseded by this continuation.

# SmartOffice — Master Runtime Verification & Pending Source Cleanup Register

**Prepared:** 30 November 2026 | **Status:** OPEN — living handoff register, not production acceptance

**Current input cumulative reference:** `SmartOffice_FinalAcceptance_Blocked_20261201_Cumulative.zip`  
**Current cumulative SHA-256:** `2c432543d2cce1f4ae4aa4d7f2778d843a0aec020534784e00b4ebd07ba373e0`

Original requested source candidate SHA-256: `90d490c7dd28c7edb69ce037cc53a4f15d78d1b6f0391ce8aa4d07a73b321375` (lineage retained).  
**Archive identity:** Use the accompanying external manifest for final ZIP SHA-256 (avoids a self-referential hash). Source cleanup executed; native acceptance open.

## Current acceptance — 1 December 2026, issue-resolution continuation

**Overall: Blocked; not production-ready.** SQL Server 2019, fresh bootstrap and authenticated runtime now work. All executed automated suites pass. The complete 75-entry register is re-reviewed: 12 Passed, 10 Blocked, 53 Pending, zero currently Failed. Pending means the complete original procedure still needs execution, not an infrastructure failure. Deferred project work stays on Pending Hold. Earlier acceptance rows/logs are historical.

Current source revision: `40e88551e07af2745992052acd5bb72bd05a0621d19a0a8c0d6a8431031268ac`. Full expected/actual, procedure, environment, issue/fix/retest and prerequisite fields are in [the current acceptance matrix](issue-resolution-20261201/Master_Runtime_Acceptance_Matrix.csv). [Defects](issue-resolution-20261201/Defect_Resolution_Report.md), [test results](issue-resolution-20261201/Automated_Test_Results.md) and [readiness](issue-resolution-20261201/Production_Readiness_Report.md) qualify these results.

| ID | Current status | Actual result / remaining gate |
|---|---|---|
| MR001 | Passed | Exact cumulative input SHA/CRC and 2,411 retained input files verified; original source candidate lineage retained. Final packaging checks are separate. |
| MR002 | Passed | Node/npm, locked dependencies, SDK 8.0.428, SQL Server 2019 Developer 15.0.4510.2 compatibility 150 and real Chromium runtime provisioned. User-local compatible ELF loader/RPATH required on managed Debian. |
| MR003 | Passed | Locked npm ci/NuGet restore pass. Inherited esbuild suites execute. Original Contact host snapshot retained with hashes; BS tests 25 pass/zero skips. No package version or lockfile changed. |
| MR004 | Passed | Full application/library TypeScript, BS build and React production build pass. Existing bundle-size warning retained. |
| MR005 | Passed | API Release build and all 32 smoke project builds pass. Real generated OpenAPI has 118 paths, including canonical and legacy exports. |
| MR006 | Passed | 342 application tests, 25 BS tests (zero skips), all six auxiliary checks, module/BS/React-server audits pass. Real SQL/browser suite results recorded separately without double counting. |
| MR007 | Passed | Canonical combined SQL regenerated after two GridId SQL fixes and explicit-column compatibility; two rebuilds produce identical hashes. No migration/PowerShell or fixture seed added. |
| MR008 | Passed | New isolated compatibility-150 database installed with 201 canonical SQL batches. Unique Identity V3 test ADMIN initialized and verified before optional demo. Repeat bootstrap refuses SQL51956. Full canonical object/seed checks execute. Actual runner was fail-fast .NET SQL batches; SQLCMD-b was not invoked. |
| MR009 | Passed | Actual API health/readiness200, Vite same-origin proxy, secure credential-envelope login/CSRF, generated OpenAPI and real ADMIN navigation pass. API SQL identity has no sysadmin/db_owner/DDL rights. |
| MR010 | Passed | All 32 compiled smoke projects execute successfully, including all 13 previously SQL-blocked projects and 19 SQL-free projects. Current fresh-only fixtures replace obsolete migration setup assertions. |
| MR011 | Pending | SQL/runtime installation blocker is cleared. Related executed suites pass, but the complete original requirement/procedure has not been executed and is not accepted. |
| MR012 | Blocked | Real standalone ADMIN and Employee login, role claims, valid CSRF, preferences logout and 44 account-security SQL checks pass. Complete authentication/email and expiry matrix, including external SMTP, remains open. |
| MR013 | Pending | 45 role-linking and 32 Users/Roles SQL/repository checks pass; actual ADMIN claim verified. Full original multi-role HTTP/browser/revocation matrix remains pending; granular permissions deferred. |
| MR014 | Pending | Actual DbExecutor SQL, choice/file/location reference validators and typed write contracts pass; Department HTTP CRUD/Unicode/duplicate/422/409/deletion pass. Complete original cross-module parity matrix not certified. |
| MR015 | Pending | SQL-primary log viewer/independence and SQL-free fallback tests pass; actual 10k event paging, cancellation/timeout and bounded detail checks execute. Full A01–A42 remains pending. |
| MR016 | Pending | SQL/runtime installation blocker is cleared. Related executed suites pass, but the complete original requirement/procedure has not been executed and is not accepted. |
| MR017 | Pending | SQL/runtime installation blocker is cleared. Related executed suites pass, but the complete original requirement/procedure has not been executed and is not accepted. |
| MR018 | Pending | AppChoicesUsage.SqlSmoke executes against its fresh constrained fixture and passes used/unused/unknown/deletion guards. Full AppChoices management UI/localization/concurrency matrix remains pending. |
| MR019 | Pending | Notification independence and stub push-delivery SQL suites pass. Two real browser contexts (desktop/mobile) receive a strict full lock; Escape/defer absent, API403, valid-version Postpone422, acknowledgement unlock and restored API200 pass. Full NT01–NT38 remains pending. |
| MR020 | Blocked | RFC8291/stub-provider delivery checks pass; they do not prove external push/OS notifications or SMTP. Real authorized provider/browser-OS delivery remains blocked. |
| MR021 | Pending | Actual same-cookie A/B preference GET304, stale GET/PATCH/DELETE409 with valid CSRF, unchanged B snapshot, quiet-hours mutation/reset and logout pass. Full original two-tab browser/local-state/outbox matrix remains pending. |
| MR022 | Pending | Actual quiet-hours string/null validation and generated OpenAPI pass. All 11 settings precedence/DST/reconnect cases not certified. |
| MR023 | Pending | 13 real authenticated desktop module-shell screenshots, sign-in/mobile and strict-lock mobile checks pass. Full theme/language/responsive/workflow matrix remains pending. |
| MR024 | Pending | All 15 export GridIds execute real queries/default and explicit-column CSV parity/XLSX/PDF. Shared SQL error130 fixed. Full 38-grid query/distinct/preferences matrix remains pending. |
| MR025 | Pending | Actual notification full-lock denial, SQL owner/membership scopes and malformed export/unknown ColumnId denials pass. Complete negative/cross-account matrix remains pending. |
| MR026 | Pending | GridHybrid.CacheSmoke passes; live source/runtime enabled-state preserved. Full SQL cache performance and isolation matrix remains pending. |
| MR027 | Pending | SQL/runtime installation blocker is cleared. Related executed suites pass, but the complete original requirement/procedure has not been executed and is not accepted. |
| MR028 | Pending | SQL/runtime installation blocker is cleared. Related executed suites pass, but the complete original requirement/procedure has not been executed and is not accepted. |
| MR029 | Pending | SQL/runtime installation blocker is cleared. Related executed suites pass, but the complete original requirement/procedure has not been executed and is not accepted. |
| MR030 | Pending | SQL/runtime installation blocker is cleared. Related executed suites pass, but the complete original requirement/procedure has not been executed and is not accepted. |
| MR031 | Pending | Real BS local/external filtering and custom arrow fixtures pass. Full controls/500+ server-list/keyboard/touch matrix remains pending. |
| MR032 | Pending | Real custom arrow selection/callback passes; complete focus/cancel/stale caller matrix remains pending. |
| MR033 | Pending | SQL/runtime installation blocker is cleared. Related executed suites pass, but the complete original requirement/procedure has not been executed and is not accepted. |
| MR034 | Pending | SQL/runtime installation blocker is cleared. Related executed suites pass, but the complete original requirement/procedure has not been executed and is not accepted. |
| MR035 | Pending | SQL/runtime installation blocker is cleared. Related executed suites pass, but the complete original requirement/procedure has not been executed and is not accepted. |
| MR036 | Pending | SQL/runtime installation blocker is cleared. Related executed suites pass, but the complete original requirement/procedure has not been executed and is not accepted. |
| MR037 | Blocked | SQL/runtime installation blocker is cleared. Related executed suites pass, but the complete original requirement/procedure has not been executed and is not accepted. |
| MR038 | Passed | Previously approved retired DropdownOptions chains remain absent and source contracts pass. No additional production path deleted. |
| MR039 | Pending | SQL/runtime installation blocker is cleared. Related executed suites pass, but the complete original requirement/procedure has not been executed and is not accepted. |
| MR040 | Pending | SQL/runtime installation blocker is cleared. Related executed suites pass, but the complete original requirement/procedure has not been executed and is not accepted. |
| MR041 | Blocked | SQL/runtime installation blocker is cleared. Related executed suites pass, but the complete original requirement/procedure has not been executed and is not accepted. |
| MR042 | Pending | SQL/runtime installation blocker is cleared. Related executed suites pass, but the complete original requirement/procedure has not been executed and is not accepted. |
| MR043 | Pending | Actual custom popup selection and internal/external list filtering fixtures pass. Full entity/Lookup/AppChoices and request-count matrix remains pending. |
| MR044 | Pending | SQL/runtime installation blocker is cleared. Related executed suites pass, but the complete original requirement/procedure has not been executed and is not accepted. |
| MR045 | Pending | SQL/runtime installation blocker is cleared. Related executed suites pass, but the complete original requirement/procedure has not been executed and is not accepted. |
| MR046 | Pending | SQL/runtime installation blocker is cleared. Related executed suites pass, but the complete original requirement/procedure has not been executed and is not accepted. |
| MR047 | Pending | SQL/runtime installation blocker is cleared. Related executed suites pass, but the complete original requirement/procedure has not been executed and is not accepted. |
| MR048 | Pending | SQL/runtime installation blocker is cleared. Related executed suites pass, but the complete original requirement/procedure has not been executed and is not accepted. |
| MR049 | Blocked | SQL/runtime installation blocker is cleared. Related executed suites pass, but the complete original requirement/procedure has not been executed and is not accepted. |
| MR050 | Passed | Native builds and all repository/typed-write contract smoke executions pass. Existing module ports retained; SQL/runtime behavior recorded in individual gates. |
| MR051 | Pending | SQL/runtime installation blocker is cleared. Related executed suites pass, but the complete original requirement/procedure has not been executed and is not accepted. |
| MR052 | Pending | SQL/runtime installation blocker is cleared. Related executed suites pass, but the complete original requirement/procedure has not been executed and is not accepted. |
| MR053 | Pending | Actual generic custom preview opens production TSX, Escape restores focus and absent registry refuses. Full live Employee/Phone/touch/lifecycle matrix remains pending. |
| MR054 | Pending | SQL/runtime installation blocker is cleared. Related executed suites pass, but the complete original requirement/procedure has not been executed and is not accepted. |
| MR055 | Pending | SQL/runtime installation blocker is cleared. Related executed suites pass, but the complete original requirement/procedure has not been executed and is not accepted. |
| MR056 | Pending | SQL/runtime installation blocker is cleared. Related executed suites pass, but the complete original requirement/procedure has not been executed and is not accepted. |
| MR057 | Blocked | SQL/runtime installation blocker is cleared. Related executed suites pass, but the complete original requirement/procedure has not been executed and is not accepted. |
| MR058 | Pending | SQL/runtime installation blocker is cleared. Related executed suites pass, but the complete original requirement/procedure has not been executed and is not accepted. |
| MR059 | Pending | SQL/runtime installation blocker is cleared. Related executed suites pass, but the complete original requirement/procedure has not been executed and is not accepted. |
| MR060 | Pending | SQL/runtime installation blocker is cleared. Related executed suites pass, but the complete original requirement/procedure has not been executed and is not accepted. |
| MR061 | Pending | SQL/runtime installation blocker is cleared. Related executed suites pass, but the complete original requirement/procedure has not been executed and is not accepted. |
| MR062 | Pending | SQL/runtime installation blocker is cleared. Related executed suites pass, but the complete original requirement/procedure has not been executed and is not accepted. |
| MR063 | Blocked | SQL/runtime installation blocker is cleared. Related executed suites pass, but the complete original requirement/procedure has not been executed and is not accepted. |
| MR064 | Pending | Canonical and legacy routes appear in actual OpenAPI. All ten Page/five Section registrations return expected capabilities and downloads. Full original EX contract checklist remains pending. |
| MR065 | Pending | Canonical export now validates and preserves explicit ColumnIds; SQL applies the same approved metadata/order validation as legacy export. Actual default and explicit-column CSV parity pass for all 15 grids. Persisted preference edge matrix remains pending. |
| MR066 | Pending | Actual selected IDs, filters, search, sort, Hindi headers and date filtering pass in the existing export smoke. Full original scope/owner/permission/column visibility matrix remains pending. |
| MR067 | Pending | Real CSV/XLSX/PDF downloads pass for all 15 grids; P14 real-writer fixture and 27 checks pass. Original full rendering/format edge matrix remains pending. |
| MR068 | Pending | Actual anonymous denial401, missing CSRF400, owner-context validation and malformed/restricted export requests pass. Complete original security/concurrency/cancellation matrix remains pending. |
| MR069 | Pending | Actual writer files and 15-grid downloads pass. Full 0/1/50k/50k+1, load/resource/cancellation matrix remains pending. |
| MR070 | Blocked | All 15 native default and explicit-column CSV parity gates now pass; controllers/repositories/SQL legacy chain retained because external/direct SQL consumers and full preservation matrix are not confirmed. |
| MR071 | Blocked | SQL/runtime installation blocker is cleared. Related executed suites pass, but the complete original requirement/procedure has not been executed and is not accepted. |
| MR072 | Pending | Real SQL-connected readiness200 and process health200 pass with no-store. Historical503 evidence retained. Full authenticated outage/restore/retry/cancellation matrix remains pending. |
| MR073 | Pending | SQL/runtime installation blocker is cleared. Related executed suites pass, but the complete original requirement/procedure has not been executed and is not accepted. |
| MR074 | Pending | SQL/runtime installation blocker is cleared. Related executed suites pass, but the complete original requirement/procedure has not been executed and is not accepted. |
| MR075 | Blocked | All executed regressions pass; SQL and authenticated browser blockers cleared. Complete original diagnostics/performance/checklist and external acceptance prerequisites remain open; production acceptance denied. |

## 1. Purpose and instructions for the final Work Mode session

Complete the remaining module development first; use the newest cumulative source, not the archive above if superseded. Carry this document forward in `docs/verification/Master_Runtime_Verification_Register.md` with original checklists and evidence. Before final acceptance reconcile every entry against the new source, add Record Previews, Toolbar, Exports and Diagnostics acceptance matrices and any subsequent tasks. Do not silently discard an earlier open gate. Existing tests are to be adopted, refined only if necessary; add missing tests rather than replacing working systems. This document is a consolidated execution register, not a replacement for the detailed original plans. All new MR checklist IDs start OPEN; past passes are historical evidence only.

Work Mode may help obtain a real runtime, but does not guarantee SQL Server, SDK, browser/OS alerts, network, SMTP or credentials. If the environment cannot support a gate, record BLOCKED with exact command/error and next prerequisite. Fix all confirmed in-scope defects, rerun affected checks and the full suite. Never equate static checks, mocks, queued messages, or a source ZIP with runtime acceptance. No separate approvals needed between routine test phases. Project owner authorized removal of redundant DropdownOptions chains and enable switch on 2026-11-30; external client migration confirmation remains a deployment gate, not a reason to restore the legacy code. Destructive operations remain restricted to isolated disposable fixtures. No business database, real customers or production credentials for testing.

### Mandatory ongoing register maintenance

This file is the single living master verification and pending-cleanup register. Every subsequent cumulative project ZIP must carry it at this exact path. Before and after each module or implementation milestone, reconcile new or changed requirements with the existing MR checklist; append new test IDs, dependencies, expected results and cleanup tasks without renumbering or deleting historical open items. When testing is performed, update the same register and the relevant original detailed checklist with actual status, source revision, environment, tester/date, commands, expected/observed results, evidence, blockers, fixes and retest outcomes. Keep source work separate from runtime verification. Reopen impacted previously passed tasks when a change invalidates their evidence. Preserve prior evidence and record superseded requirements explicitly. Never mark a task passed merely because code exists. Maintain this register during development, not only at final delivery. Before every handoff verify that the updated register and referenced evidence/checklists travel with the source archive.

### Maintenance log

#### 1 December 2026 — final acceptance execution, run 01

Exact Library archive retrieved; SHA-256 matches the owner-supplied value, ZIP CRC clean, 2,215 regular files. New isolated extraction; no business database accessed. Node 24.22.3/npm 11.19.1 and Chromium present. Locked `npm --prefix client ci` succeeded (247 packages). No dependency versions changed. Evidence directory: `final-acceptance-20261201/`.

- MR001 archive verification Passed; checklist reconciliation remains in progress.
- MR002–MR005 toolchain/native acceptance in progress. Full TS reproduced TS2304: missing `BsGridExportSource` type import in the existing GridId provider. Minimal import correction applied; retest pending.
- MR006 baseline application run: 277 passed, 5 failures. Four test files invoke `tsc` from PATH; initial root invocation lacked the installed client binary directory. Rerun will use the locked local compiler. Export dialog test lacked the JSDOM `HTMLElement` global used by the existing dialog focus behavior; corrected its environment without removing assertions. Retest pending. Logs: `baseline-client-tests.log`, `baseline-typecheck.log`.
- BS baseline: 23 passed, 2 existing conditional Contact integration skips. Those require the separate Contact baseline (`PTS_CONTACT_CLIENT_ROOT`), outside this SmartOffice archive; no new skip introduced. Evidence: `baseline-bs-tests.log`.
- MR070 remains Blocked pending native parity and external/direct SQL migration confirmation. Retained legacy export chain unchanged.

All earlier evidence and original MR identifiers below are preserved. Per-entry current acceptance and detailed checklist updates will be appended as actual runs complete; historical passed source checks do not establish current runtime acceptance.

#### Run 02 — native compile and regression recovery

- Locked packages installed unchanged; esbuild 0.25.12 usable. Full application regression now **342 passed, zero failed, zero skipped** (`retest-client-tests-02.log`); all eight previously blocked initializations execute. Full TS passes after missing type import fix (`retest-typecheck-01.log`). BS library native build and React production build pass; Vite reports a 2.1 MB main chunk warning, to measure during browser/performance work.
- .NET SDK 8.0.428 installed; NuGet restore succeeds. Native API compile exposed malformed EntityTypes generic return syntax; corrected to match repository and controller. Release build passes with three inherited nullable warnings (`retest-dotnet-build-01.log`); runtime implications under review.
- Export JSDOM regression now exercises the actual BS dialog, modal focus and BS dropdown options, preserving date validation, format, selected/all matching and download assertions (`retest-export-dialog-03.log`). Removed obsolete native dialog stubs; no production dialog change.
- SQL-free compiled smokes running. P08 reflection used an Employee patch command where the property belongs to its Changes value; corrected target. P13 added a fourth query in the existing export-capability test but retained expected count 3; corrected exact count to 4. Retests pending; no assertions disabled.
- Module and BS consumer audits pass. Canonical Combined SQL rebuilt twice with unchanged SHA-256 `c6ebe702739f3332351cba4e0401857743c1f5cf315d3324492dab28742320a4`.
- SQL Server 2019 15.0.4510.2-5 package integrity verified, user-local native dependencies and sqlcmd 18.4.0001.1 installed. Actual server startup and fresh setup still in progress. No existing database accessed.

| Date | Change | Status / evidence |
|---|---|---|
| 2026-11-30 | Embedded the master register in the cumulative DropdownOptions source and added mandatory maintenance instructions. | Documentation-only revision; all existing open tasks retained, no new runtime test executed. |

| 2026-11-30 | Applied all seven legacy retirement chains; removed old alias and enable/fallback gate; updated contracts and tests. | 66 focused pass, 210 broad pass, 11 inherited failures; 21 BS pass / 2 inherited fail / 2 skip. Native gates remain open. |

## 2. Baseline status and non-runtime work

- Master list: 21/25 modules addressed (18 Source Done/Finalized, 3 source candidates). Remaining module discussions: #21 Record Previews, #22 Toolbar, #18 Exports, #16 Diagnostics. This is not a runtime completion percentage.
- DropdownOptions permanent central default; all seven legacy backend chains removed, no enable config or old central route alias. 12 source registrations unchanged. 66 focused tests passed; broad 210 pass including focused, 11 same inherited failures; BS 21 pass, 2 same fail, 2 skip. Native acceptance remains open.
- 121-row current tracker: SOURCE VERIFIED: 38, PARTIAL — SOURCE/VERIFICATION: 13, PARTIAL — HISTORICAL: 2, SOURCE DONE — EXTERNAL PENDING: 1, SOURCE DONE — RUNTIME PENDING: 51, BLOCKED — RUNTIME: 15, BLOCKED — EXTERNAL: 1. See `docs/dropdown-options/Final_Cleanup_Checklist.csv`.
- Settings 31 checkpoints: 9 pass, 14 partial, 8 blocked. Grids 70 checkpoints: 11 pass, 46 partial, 13 blocked (historical source reports). Reconcile against latest source; do not combine these counts into a project test percentage.
- Prior 29 Nov runtime delivery had actual SQL 2022 compatibility 150 and browser proof; its 44/46 screenshot slots passed/captured, actual OS alerts slots 33/44 and external SMTP remain outstanding. This is historical evidence, not a SQL Server 2019 or current-build pass.

## 3. Sequential master runtime checklist

For each ID record: status (OPEN/PASS/FAIL/BLOCKED/approved N/A), exact source SHA, environment/version, fixture, command/input, expected vs observed result, exit code, evidence path, defect/fix, rerun result, tester/date. PASS requires actual evidence. Do not count N/A as passed. Use logs/screenshots/SQL assertions with tokens and personal data redacted.

### Phase 1 — Environment, native build and baseline

- [x] **MR001 — Freeze newest ZIP and inventory.** Verify SHA/CRC, source manifest and all retained trackers; register new modules and open issues.

- [x] **MR002 — Provision toolchain.** Use .NET 8 SDK for net8.0, SDK supporting .slnx if used, compatible Node/npm, SQL Server 2019 Developer compatibility 150, actual browser and Playwright; record versions.

- [x] **MR003 — Restore dependencies.** npm ci using lockfile; recover missing authoritative BASELINE_METADATA.json; resolve 10 esbuild startup failures and inherited BS failures/skips; no synthetic fixture or weakened assertions.

- [x] **MR004 — Compile client.** Full TypeScript, BS library build, React production build; resolve actual compiler errors and rerun.

- [x] **MR005 — Compile server.** Restore/build API and affected smoke projects, verify DI startup/lifetimes, inspect warnings and OpenAPI.

- [x] **MR006 — Run source and unit suites.** Run full application, BS control, module structure and React/server contract suites, compare with baseline; do not double-count focused tests.

### Phase 2 — Fresh SQL and running application

- [x] **MR007 — Rebuild canonical SQL.** Run builder twice; compare hashes; verify no USE statements added, migration or PowerShell; fixtures excluded.

- [x] **MR008 — Fresh database and bootstrap.** Create new isolated SQL Server 2019 DB compat 150; run Combined_Setup, Initialize_Administrator, Verify_Fresh_Administrator in order with SQLCMD -b; zero Employees, one standalone activated ADMIN + ADMIN role; repeat initializer refuses safely.

- [x] **MR009 — Run real host.** Configure secure local connection; API /api/health and /api/ready, Vite same-origin proxy, cookie/CORS/CSRF, generated Swagger; use least-privilege app principal.

- [x] **MR010 — Smoke suites.** Run compiled repository contracts, DbExecutor, validators, server write contracts and all applicable module smokes; inspect prerequisites before running historical harnesses.

- [ ] **MR011 — Recovery/rollback.** Prove coordinated client/server rollback with matching disposable DB setup, no write replay or accidental company data access.

### Phase 3 — Application core and reusable relationships

- [ ] **MR012 — Authentication and users.** Standalone user and Employee-linked provisioning; account activation/login/logout, invalid credentials, expiry, disabled/unactivated users, password change/reset and administrator protection; real email pickup and separately external SMTP with authorized test profile.

- [ ] **MR013 — Roles and existing security.** Multi-role claims/token/session, CanManage, role update/revocation, existing ADMIN protections; granular Permissions remains On Hold.

- [ ] **MR014 — Repository contracts and validation.** Scoped DI instance alignment; typed models, CRUD, validation/422 and rollback, DbExecutor commands/transactions/cancellation, choice/file/location validators; existing API response/error contracts.

- [ ] **MR015 — Logging.** ApplicationIdentity code/name validation, sync/async logs, correlation, level/redaction, SQL failure/file fallback/dual failure, rollover, cross-app isolation, protected query tokens, scoped purge, log viewer detail and authorization. Execute A01–A42.

- [ ] **MR016 — Common masters and business references.** Country/State/City cascade, Department/Skill CRUD and Employee reference module CRUD/search/sections; localization/formatting; active/inactive choices and validators.

- [ ] **MR017 — Relationships and Entity Types.** Execute T01–T28 reusable-core scenarios: owner composite identity and denied scope, Phone direct FK, Address, Document upload/versions/delete/restore/download, Notes, concurrency, context switching and generic no-HR fixture.

- [ ] **MR018 — AppChoices.** Group/choice CRUD, localized ID/code/name values, targeted refresh, usage SP true/false/unknown, transactional deletion guard/409, SQL failure protection and concurrency; AppChoicesUsage.SqlSmoke.

- [ ] **MR019 — Notification independence.** Execute NT01–NT38: standalone accounts, HRMS/non-HR audience, delegation, recipient/sender isolation, schedule, module/app/full locks, lifecycle, draft conflicts, SignalR, outbox/retry, quiet hours and protected grids.

- [ ] **MR020 — Real notification/email delivery.** Capture actual browser/OS reminder/alert slots 33 and 44 on supported browser/OS with permission; Web Push subscription/revocation and delivery; external SMTP only with authorized account/test recipient. Stub/pickup success does not prove external delivery.

### Phase 4 — Settings and Preferences

- [ ] **MR021 — Account isolation.** Two same-cookie tabs A/B; form preference persistence across reload/logout, app scope, stale GET/304/PATCH/DELETE with valid CSRF, 409 mismatch, no B DB/outbox changes, no replay, old-tab local expiry without logging out B.

- [ ] **MR022 — Setting semantics.** All 11 registry keys, defaults/locks/user precedence, invalid/unknown/no-op/reset, ETag/concurrency, signals and reconnect; generated Quiet Hours string/null contract, overnight/DST and mandatory lock.

- [ ] **MR023 — UI parity.** English/Hindi, dates/times/timezones, alignment, form control sizing, dirty/cancel/reload, per-grid defaults and RowVersion/409; run settings account-switch smoke; re-review T01–T31.

### Phase 5 — Grid B++

- [ ] **MR024 — Grid execution and parity.** All 38 GridIds (6 Standard, 32 Specialized per source report); compare same fixture rows/counts, filters/search/sort/page, distinct values, preferences and exports; verify single dispatcher and unknown/protected IDs.

- [ ] **MR025 — Grid security and context.** Owner/document/note, manager/cascade, application logs, Users/Roles, session context pooling, notification sender/recipient and restricted exports; account isolation and authorization negative cases.

- [ ] **MR026 — Grid metadata/cache.** Run GridHybrid.CacheSmoke; actual catalog/metadata version, root/columns validation, cold/warm TTL, eviction/bounds/coalescing, failed/canceled fill, cross-db/app/account/instance isolation, reload and 409 preferences.

- [ ] **MR027 — Independent neutral fixture.** Metadata-only registered grid, version bump, UI/API without shared engine rebuild; reject unsafe protected root/columns and unsupported export. Do not add fixture to production setup.

- [ ] **MR028 — Grid performance.** Same dataset/load compare SQL commands, logical reads/CPU, latency p50/p95, payload/cache; validate actual benefit before enabling structural cache (currently disabled in source). Re-review C01–C70.

### Phase 6 — DropdownOptions and independent popups

- [ ] **MR029 — Central API/SQL parity.** All 12 sources list/search/resolve; compare old/new typed Id/Value/DisplayText/cells/order, active/inactive saved values, context, missing/invalid parent, no cross-account or Role denial leaks; bounds, correlation and partial failure.

- [ ] **MR030 — Actual consumers.** Country in State form, State in City form, Employee currency/timezone/salary formatting, phone owner string ID, Employee Department/Country/State/City/Manager, User Role, Employee Search Form 2, sections/filter and non-schema custom usages.

- [ ] **MR031 — Default and editable control modes.** Regular/searchable/editable dropdown/combobox, local vs server searchable columns, eager/lazy, multi-column, multi-select and typed binding, clear/disabled/read-only, edit resolution, 500+ list/100-search result bounds, no silent truncation.

- [ ] **MR032 — Custom arrow content.** Existing popup opens custom GridId or non-grid component in place of regular list; no new search icon; no duplicate fetch; Grid search/sort/filter/page/selection/callback, width/scroll/viewport/keyboard/focus/Escape/outside/cancel and stale caller/account handling.

- [ ] **MR033 — Lookup independence and overrides.** Inline central default and explicit inlineQuerySource custom override; independent existing search button/center popup, pickerSource/filters, selected value/display, context and true Grid pagination; existing choices and static lists unchanged.

- [ ] **MR034 — Cache and connectivity.** Batch eligible independent sources, same source dedup, warm cache, local search no HTTP, bounded debounced server requests, stale response/cancel, account/language/scope, mutations targeted refresh and outage/recovery; no duplicate custom-provider fetch.

- [ ] **MR035 — Native tests and benchmark.** Run Architecture.OptionSourceV6.Smoke with current names/route; compare SQL/HTTP counts, payloads and latency against retained baseline; security/CSRF/notification gates, default enabled production-like test with safe isolated environment. Re-review DO00–DO12.

- [ ] **MR036 — Pilot retirement.** After equivalent actual UI coverage remove development-only Department pilot and related activation-only paths if unused; verify all ordinary controls still work.

### Phase 7 — Post-cleanup verification and final regression

- [ ] **MR037 — External consumer transition.** Project owner authorized retirement; source removal done. Verify external/generated clients use the canonical batch route and no deployed settings rely on the obsolete flag. Confirm notification gate/auth and deployment migration; do not reapply retirement patch.

- [x] **MR038 — Apply prepared cleanup (source only).** All seven chains applied to actual source; removed DTOs/interfaces/methods/DI/duplicate SQL and obsolete alias/flag. Source guard 4/4 passed; 10 obsolete C# files deleted. See `docs/dropdown-options/Final_Cleanup_Report.md`. Native verification is MR039, not passed by this source check.

- [ ] **MR039 — Post-removal validation.** Native build/DI, Swagger routes, all 12 sources, full form/browser/SQL/security regression; verify all retired URLs return 404 for authenticated allowed accounts; no central enable switch, canonical read-only POST still subject to auth/CSRF/notification locks. Confirm AppChoices/specialized flows and business CRUD. Roll back coordinated source in disposable environment if needed.

- [ ] **MR040 — New modules.** Append and execute final Record Previews, Toolbar, Exports, Diagnostics checklists once their implementation exists. Exports and Diagnostics currently not done; no assumptions about final feature design.

- [ ] **MR041 — Final acceptance.** Repeat full build/SQL/API/browser/security/regression/performance suite and original trackers; record new failures and fixes; exact candidate hash, final logs, screenshots, updated master module grid and source ZIP; no production release claim with unresolved required gates.

- [ ] **MR042 — Permanent central configuration.** Start with no DropdownOptions/OptionSourceV6 enable setting; prove canonical source works in non-Development environment for authorized users; deny unauthenticated/unauthorized requests and verify limits. Confirm old settings are no longer read and old route is absent.

## 4. Exact setup commands (from current README/package scripts)

Run from the extracted project root; verify commands against the eventual latest source. No passwords in logs. SQL smoke fixtures must use the exact documented opt-in and distinct disposable databases; do not blindly run all historic smokes against the same DB.

```sh
npm --prefix client ci
npm --prefix client run typecheck
npm --prefix client run build:library
npm --prefix client run build
node --test client/tests/*.test.cjs
node scripts/check-module-structure.mjs
npm --prefix client run check:react-server-contracts
dotnet restore server/ptsOffice.Api/ptsOffice.Api.csproj
dotnet build server/ptsOffice.Api/ptsOffice.Api.csproj -c Release
node scripts/rebuild-combined.mjs
```

Run SQLCMD with stop-on-error against a newly created empty database with compatibility level 150, in order: `database/Utilities/Combined_Setup.sql`, `Initialize_Administrator.sql`, `Verify_Fresh_Administrator.sql`. OptionalDemo only for isolated fixtures. Use existing SQL-only administrator setup. Run API `dotnet run --project server/ptsOffice.Api` and React `npm --prefix client run dev -- --host 127.0.0.1`; existing dev ports 5089/5173 and /api proxy (check launch configuration). Do not use a shared production database. Use the existing smoke projects with documented arguments, current contract names and opt-ins.

### Existing smoke project inventory (from ZIP)

- `server/tests/AppChoicesUsage.SqlSmoke/AppChoicesUsage.SqlSmoke.csproj`

- `server/tests/ApplicationLogs.Smoke/ApplicationLogs.Smoke.csproj`

- `server/tests/Architecture.Completion.Smoke/Architecture.Completion.Smoke.csproj`

- `server/tests/Architecture.Department.Smoke/Architecture.Department.Smoke.csproj`

- `server/tests/Architecture.Foundation.Smoke/Architecture.Foundation.Smoke.csproj`

- `server/tests/Architecture.OptionSourceV6.Smoke/Architecture.OptionSourceV6.Smoke.csproj`

- `server/tests/Architecture.P06.Smoke/Architecture.P06.Smoke.csproj`

- `server/tests/Architecture.P07.Smoke/Architecture.P07.Smoke.csproj`

- `server/tests/Architecture.P08.Smoke/Architecture.P08.Smoke.csproj`

- `server/tests/Architecture.P09.Smoke/Architecture.P09.Smoke.csproj`

- `server/tests/Architecture.P10.Smoke/Architecture.P10.Smoke.csproj`

- `server/tests/Architecture.P11.Smoke/Architecture.P11.Smoke.csproj`

- `server/tests/Architecture.P12.Smoke/Architecture.P12.Smoke.csproj`

- `server/tests/Architecture.P13.Smoke/Architecture.P13.Smoke.csproj`

- `server/tests/Architecture.P14.Smoke/Architecture.P14.Smoke.csproj`

- `server/tests/Architecture.P15.Smoke/Architecture.P15.Smoke.csproj`

- `server/tests/Architecture.RepositoryContracts.Smoke/Architecture.RepositoryContracts.Smoke.csproj`

- `server/tests/ControlCoverage.Smoke/ControlCoverage.Smoke.csproj`

- `server/tests/DbExecutor.SqlSmoke/DbExecutor.SqlSmoke.csproj`

- `server/tests/EmailService.Smoke/EmailService.Smoke.csproj`

- `server/tests/GridHybrid.CacheSmoke/GridHybrid.CacheSmoke.csproj`

- `server/tests/Logging.Smoke/Logging.Smoke.csproj`

- `server/tests/LoggingIndependence.SqlSmoke/LoggingIndependence.SqlSmoke.csproj`

- `server/tests/NotificationDelivery.Smoke/NotificationDelivery.Smoke.csproj`

- `server/tests/NotificationIndependence.SqlSmoke/NotificationIndependence.SqlSmoke.csproj`

- `server/tests/ReferenceValidators.SqlSmoke/ReferenceValidators.SqlSmoke.csproj`

- `server/tests/SelectedPending.Smoke/SelectedPending.Smoke.csproj`

- `server/tests/ServerWriteContracts.Smoke/ServerWriteContracts.Smoke.csproj`

- `server/tests/SixItems.Smoke/SixItems.Smoke.csproj`

- `server/tests/UserAccountTabs.Smoke/UserAccountTabs.Smoke.csproj`

- `server/tests/UserRoleLinking.Smoke/UserRoleLinking.Smoke.csproj`

- `server/tests/UsersRoles.Smoke/UsersRoles.Smoke.csproj`

## 5. Completed source cleanup and remaining native acceptance

All seven chains are removed from the actual cumulative source. This is not a prepared patch or a future task. The ten obsolete C# files, seven controller actions, seven interface methods, seven repository methods, shared Phone helper/interface/DI and duplicate queries are gone. Prior internal React cleanup remains intact. No old central enable/config fallback or `/api/options/query` alias remains. Source verification guards pass; native build/SQL/API/browser and external consumer transition remain open.

| ID | Controller/action | Interface/repository | DTO / additional cleanup | Status |
|---|---|---|---|---|
| LC01 | DepartmentsController.Options | IDepartmentQueries / DepartmentRepository.OptionsAsync | DepartmentOptionsRequest, DepartmentOptionsResult and obsolete import/comment | REMOVED — source verified |
| LC02 | SkillsController.Options | ISkillQueries / SkillRepository.OptionsAsync | SkillOptionsRequest/Result | REMOVED — source verified |
| LC03 | CountriesController.Options | ICountryQueries / CountryRepository.OptionsAsync | CountryOptionsRequest/Result | REMOVED — source verified |
| LC04 | StatesController.Options | IStateQueries / StateRepository.OptionsAsync | StateOptionsRequest/Result | REMOVED — source verified |
| LC05 | CitiesController.Options | ICityQueries / CityRepository.OptionsAsync | CityOptionsRequest/Result | REMOVED — source verified |
| LC06 | EmployeesController.Catalog | IEmployeeQueries / EmployeeRepository.CatalogAsync | CatalogOption and Currency/TimeZone switch | REMOVED — source verified |
| LC07 | PhoneNumbersController.EmployeeOptions | IPhoneQueries / PhoneRepository.EmployeeOptionsAsync | RelatedRecordRepository.EmployeeOptions, IEmployeeOwnerOptions, EmployeeOwnerChoice and DI | REMOVED — source verified |
| LC08 | Central alias and enable switch | DropdownOptionsController, NotificationApplicationGate | appsettings section and legacy fallback | REMOVED — source verified |

Do not apply the historical retirement patch again. Native MR039/MR042 and external consumer transition MR037 remain open. Preserve AppChoices, specialized notifications/owner APIs, existing full Lookup picker definitions, security, and generic custom providers.

Other non-runtime open items: historical V6 162-item tracker/270 references and original acceptance reconciliation (not recovered); complete consumer inventory beyond 15 authored bindings; test-pilot cleanup after coverage; inspect and resolve actual partial source conditions in Annex A, not automatically classify all as runtime-only. Permissions, parser/controller refactor and actual Code Generator modification remain out of scope. New modules are separate development, not runtime blockers.

## 6. Original registers and evidence to preserve

Paths relative to current project root, all verified present in current ZIP unless identified as historical external reference:

- `docs/dropdown-options/Final_Cleanup_Report.md`

- `docs/dropdown-options/Final_Cleanup_Checklist.csv`

- `docs/dropdown-options/Source_Closure_Report.md` (historical)

- `docs/dropdown-options/Source_Closure_Checklist.csv`

- `docs/dropdown-options/Updated_Master_Module_Grid.tsv`

- `docs/grids/Grids_Verification_Report.md`

- `docs/grids/Grids_Performance_Verification.md`

- `docs/settings/Settings_and_Preferences_Verification_Report.md`

- `docs/architecture/SmartOffice_ReusableCore_Relationship_ImplementationReport.md`

- `docs/architecture/Notification_Independence_ImplementationReport.md`

- `docs/architecture/ApplicationLogging_Independence_ImplementationReport.md`

- `docs/architecture/AppChoices_Usage_StoredProcedure_ImplementationReport.md`

- `docs/auth/SmartOffice_Independent_Users_Auth_Implementation.md`

- `docs/RepositorySimplification/08_ConsistencyImplementationPlanAndReport.md`

- `docs/Final_Runtime_Verification_Report.md`

- `docs/Recovered_Delivery_Verification_20261129.md`

Historical logs: `docs/verification/evidence/`, `docs/verification/grids/`, `docs/verification/dropdown-options-source-closure/` and respective module-specific verification directories. Use exact current run output for final acceptance. Preserve original row identifiers; this register does not supersede original requirements.

## Annex A — DropdownOptions outstanding original rows (verbatim task, status and remaining gate)

The following rows are extracted from the current 121-row CSV. The 37 SOURCE VERIFIED rows are excluded here, but must remain in the original tracker for final regression. Source Done does not equal live PASS.

| Original ID | Task | Current classification | Remaining gate / exception |
|---|---|---|---|

| DO00.02 | Inventory all DRP/CMB/editable aliases, LKP inline, static, AppChoices, filters/sections and explicit props | PARTIAL — SOURCE/VERIFICATION | All current authored SourceKey bindings checked; external/non-schema custom usages and live path coverage not certified. |

| DO00.07 | Recover original V6 checklist and correction evidence if accessible | PARTIAL — HISTORICAL | Historical V6 tracker not recovered |

| DO00.08 | Capture baseline tests, runtime prerequisites and actual cold/warm request metrics | PARTIAL — SOURCE/VERIFICATION | See remaining conditions in report; native/interaction verification where applicable |

| DO00.09 | Identify external clients, generated API docs, deployment flags and consumers | SOURCE DONE — EXTERNAL PENDING | Owner approved removal; local code has no legacy consumers. External/generated deployment inventory not accessible; confirm migration before deploy. |

| DO01.03 | Decide old central route/SP/config alias requirements using external usage ledger | SOURCE VERIFIED | One canonical route; previous alias and enable fallback removed; project owner authorized permanent central default. |

| DO02.07 | Run targeted tests, module/control audits and compile where available | SOURCE DONE — RUNTIME PENDING | Native verification pending for behavioral acceptance |

| DO03.01 | Verify list/search/resolve for all 12 registered SourceKeys | SOURCE DONE — RUNTIME PENDING | Native verification pending for behavioral acceptance |

| DO03.02 | Verify Department and Skill active/deleted filtering and cells | SOURCE DONE — RUNTIME PENDING | Native verification pending for behavioral acceptance |

| DO03.03 | Verify Country/State/City all-parent and required-parent variants | SOURCE DONE — RUNTIME PENDING | Native verification pending for behavioral acceptance |

| DO03.04 | Verify Currency/TimeZone labels and codes | SOURCE DONE — RUNTIME PENDING | Native verification pending for behavioral acceptance |

| DO03.05 | Verify PhoneOwner string value, EmployeeManager and Role policies | SOURCE DONE — RUNTIME PENDING | Native verification pending for behavioral acceptance |

| DO03.06 | Test batch correlation, duplicate context, typed numeric/string values | SOURCE DONE — RUNTIME PENDING | Native verification pending for behavioral acceptance |

| DO03.07 | Test limits 0/1/500/501+, search/resolve and batch size | PARTIAL — SOURCE/VERIFICATION | City/State uses bounded lazy server search. Local sources exceeding 500 intentionally show explicit overflow; no unbounded list/pagination. Live boundary tests pending. |

| DO03.08 | Test invalid source, filters, SQL injection attempts and unauthenticated/CSRF | SOURCE DONE — RUNTIME PENDING | Native verification pending for behavioral acceptance |

| DO03.09 | Test partial denial vs fatal error, cancellation, timeout and retry | PARTIAL — SOURCE/VERIFICATION | See remaining conditions in report; native/interaction verification where applicable |

| DO03.10 | Compare SQL command counts and logical reads against baseline | BLOCKED — RUNTIME | BLOCKED — native environment or acceptance |

| DO03.11 | Close only proven parity gaps in existing code | PARTIAL — SOURCE/VERIFICATION | See remaining conditions in report; native/interaction verification where applicable |

| DO04.01 | Verify existing scoped cache and dedup, max entries and TTL | SOURCE DONE — RUNTIME PENDING | Native verification pending for behavioral acceptance |

| DO04.02 | Verify real eager form batching using existing queue | BLOCKED — RUNTIME | BLOCKED — native environment or acceptance |

| DO04.03 | Verify lazy and hidden/collapsed source loading | SOURCE DONE — RUNTIME PENDING | Native verification pending for behavioral acceptance |

| DO04.04 | Verify local search columns and server autocomplete/debounce/min length | PARTIAL — SOURCE/VERIFICATION | See remaining conditions in report; native/interaction verification where applicable |

| DO04.05 | Verify selected label hydration and typed id/value/cells | SOURCE DONE — RUNTIME PENDING | Native verification pending for behavioral acceptance |

| DO04.06 | Verify mutation events and dependent source invalidation | SOURCE DONE — RUNTIME PENDING | Native verification pending for behavioral acceptance |

| DO04.07 | Verify cancellation, concurrent subscriber and stale response protection | SOURCE DONE — RUNTIME PENDING | Native verification pending for behavioral acceptance |

| DO04.11 | Resolve only proven provider/mode gaps | SOURCE DONE — RUNTIME PENDING | Native verification pending for behavioral acceptance |

| DO05.02 | Implement optional generic whole-content slot in existing Dropdown popup branch | SOURCE DONE — RUNTIME PENDING | Native verification pending for behavioral acceptance |

| DO05.03 | Implement equivalent minimal ComboBox integration where needed | SOURCE DONE — RUNTIME PENDING | Native verification pending for behavioral acceptance |

| DO05.04 | Wire typed selection through existing form commit and selected label | SOURCE DONE — RUNTIME PENDING | Native verification pending for behavioral acceptance |

| DO05.05 | Preserve cancel/outside/Escape and no-selection semantics | SOURCE DONE — RUNTIME PENDING | Native verification pending for behavioral acceptance |

| DO05.06 | Handle keyboard and focus for interactive child grid | PARTIAL — SOURCE/VERIFICATION | See remaining conditions in report; native/interaction verification where applicable |

| DO05.07 | Preserve scroll/resize/viewport/width/portal behavior | PARTIAL — SOURCE/VERIFICATION | See remaining conditions in report; native/interaction verification where applicable |

| DO05.08 | Handle read-only/disabled/required parent/unmount/account switch | SOURCE DONE — RUNTIME PENDING | Native verification pending for behavioral acceptance |

| DO05.09 | Verify current multi-selection behavior remains intact | PARTIAL — SOURCE/VERIFICATION | See remaining conditions in report; native/interaction verification where applicable |

| DO05.10 | Suppress ordinary fetch when custom content owns data | SOURCE DONE — RUNTIME PENDING | Native verification pending for behavioral acceptance |

| DO05.11 | Build test-only custom component with existing GridId/BsDataGrid | SOURCE DONE — RUNTIME PENDING | Native verification pending for behavioral acceptance |

| DO05.12 | Build test-only custom non-grid content | SOURCE DONE — RUNTIME PENDING | Native verification pending for behavioral acceptance |

| DO05.13 | Run standalone BS library regression and accessibility checks | PARTIAL — SOURCE/VERIFICATION | See remaining conditions in report; native/interaction verification where applicable |

| DO06.01 | Use existing inlineQuerySource for central list/search/resolve | SOURCE DONE — RUNTIME PENDING | Native verification pending for behavioral acceptance |

| DO06.02 | Respect caller inlineQuerySource override and existing custom definitions | SOURCE DONE — RUNTIME PENDING | Native verification pending for behavioral acceptance |

| DO06.03 | Preserve existing search icon, center dialog, onLookupClick, picker filters | SOURCE DONE — RUNTIME PENDING | Native verification pending for behavioral acceptance |

| DO06.04 | Verify manager, Role, Department, Country, State and City lookup inline | SOURCE DONE — RUNTIME PENDING | Native verification pending for behavioral acceptance |

| DO06.05 | Verify existing full browse path with central inline and with custom inline | SOURCE DONE — RUNTIME PENDING | Native verification pending for behavioral acceptance |

| DO06.07 | Verify selected record callback and stale context/record guards | SOURCE DONE — RUNTIME PENDING | Native verification pending for behavioral acceptance |

| DO07.01 | Migrate StateDetailForm Country and CityDetailForm State source | SOURCE DONE — RUNTIME PENDING | Native verification pending for behavioral acceptance |

| DO07.02 | Migrate Employee Currency and TimeZone and salary formatting resolve | SOURCE DONE — RUNTIME PENDING | Native verification pending for behavioral acceptance |

| DO07.03 | Migrate PhoneOwner field in standalone/embedded forms | SOURCE DONE — RUNTIME PENDING | Native verification pending for behavioral acceptance |

| DO07.04 | Verify Employee department/country/state/city inline and manager source | SOURCE DONE — RUNTIME PENDING | Native verification pending for behavioral acceptance |

| DO07.05 | Verify Employee Search Form 2 lookup/filter binding | SOURCE DONE — RUNTIME PENDING | Native verification pending for behavioral acceptance |

| DO07.06 | Verify User Role source and assignment | SOURCE DONE — RUNTIME PENDING | Native verification pending for behavioral acceptance |

| DO07.07 | Cover Department/Skill/City legacy endpoints with parity fixtures | SOURCE DONE — RUNTIME PENDING | Native verification pending for behavioral acceptance |

| DO07.08 | Audit remaining form/section/search/filter controls and non-schema consumers | SOURCE DONE — RUNTIME PENDING | Native verification pending for behavioral acceptance |

| DO07.09 | Retire test-only Department pilot from production form only after equivalent coverage | PARTIAL — SOURCE/VERIFICATION | Pilot retained development-only pending equivalent browser evidence; obsolete per-source frontend gate removed. |

| DO08.01 | Run fresh SQL Server 2019 compatibility 150 setup and admin bootstrap | BLOCKED — RUNTIME | BLOCKED — native environment or acceptance |

| DO08.02 | Run .NET restore/build/DI and native smoke tests | BLOCKED — RUNTIME | BLOCKED — native environment or acceptance |

| DO08.03 | Run npm ci/typecheck/library/app production build and tests | BLOCKED — RUNTIME | BLOCKED — native environment or acceptance |

| DO08.04 | Run real browser test matrix for default/editable/multi-column and custom popup | BLOCKED — RUNTIME | BLOCKED — native environment or acceptance |

| DO08.05 | Run live auth/security tests including Role/owner/notification/CSRF | BLOCKED — RUNTIME | BLOCKED — native environment or acceptance |

| DO08.06 | Run same-data baseline vs central network/SQL/p95 measurement | BLOCKED — RUNTIME | BLOCKED — native environment or acceptance |

| DO08.07 | Review seven legacy chains with external consumer owners | BLOCKED — EXTERNAL | BLOCKED — external owner clearance |

| DO08.08 | Test coordinated server/client rollback and existing action independence | BLOCKED — RUNTIME | BLOCKED — native environment or acceptance |

| DO08.09 | Approve source-by-source normal path eligibility | BLOCKED — RUNTIME | BLOCKED — native environment or acceptance |

| DO09.01 | Replace test-only environment restriction deliberately for accepted source policy | SOURCE DONE — RUNTIME PENDING | No environment or enable gate; auth/CSRF/notification policy retained. |

| DO09.02 | Enable canonical central source path by default for verified ordinary fields | SOURCE DONE — RUNTIME PENDING | Default permanent central flow; appsettings flag and old fallback absent. |

| DO09.04 | Run production-like route/browser trace and warm cache | BLOCKED — RUNTIME | BLOCKED — native environment or acceptance |

| DO10.01 | LC01 Department: remove action, interface method, repository SQL, request and result record | SOURCE DONE — RUNTIME PENDING | Department action, query interface method, repository SQL/method and applicable obsolete model/helper removed from main source; retirement guard passes. Native compile and live parity still pending. |

| DO10.02 | LC02 Skill: remove action, interface method, repository SQL, request/result files | SOURCE DONE — RUNTIME PENDING | Skill action, query interface method, repository SQL/method and applicable obsolete model/helper removed from main source; retirement guard passes. Native compile and live parity still pending. |

| DO10.03 | LC03 Country: remove action, interface method, repo SQL, DTO files and loadCountryOptions | SOURCE DONE — RUNTIME PENDING | Country action, query interface method, repository SQL/method and applicable obsolete model/helper removed from main source; retirement guard passes. Native compile and live parity still pending. |

| DO10.04 | LC04 State: remove action, interface method, repo SQL, DTO files and loadStateOptions | SOURCE DONE — RUNTIME PENDING | State action, query interface method, repository SQL/method and applicable obsolete model/helper removed from main source; retirement guard passes. Native compile and live parity still pending. |

| DO10.05 | LC05 City: remove action, interface method, repo SQL, DTO files | SOURCE DONE — RUNTIME PENDING | City action, query interface method, repository SQL/method and applicable obsolete model/helper removed from main source; retirement guard passes. Native compile and live parity still pending. |

| DO10.06 | LC06 Employee catalog: remove action, query method, SQL, private record, RTK endpoint/hook and legacy mappings | SOURCE DONE — RUNTIME PENDING | Employee Catalog action, query interface method, repository SQL/method and applicable obsolete model/helper removed from main source; retirement guard passes. Native compile and live parity still pending. |

| DO10.07 | LC07 Phone: remove action/query/repo/helper/DI and legacy phoneOwner.api.ts only if unused | SOURCE DONE — RUNTIME PENDING | Phone EmployeeOptions action, query interface method, repository SQL/method and applicable obsolete model/helper removed from main source; retirement guard passes. Native compile and live parity still pending. |

| DO10.10 | Remove obsolete pilot/test activation paths and stale imports conditionally | PARTIAL — SOURCE/VERIFICATION | Pilot retained development-only pending equivalent browser evidence; obsolete per-source frontend gate removed. |

| DO10.11 | Update old contract/smoke tests to assert new approved architecture | SOURCE DONE — RUNTIME PENDING | Updated old compiled contract smoke and Employee HTTP/browser smoke; new retirement guards pass, native smokes not run. |

| DO10.12 | Scan source, runtime routes, generated OpenAPI and consumers for retired symbols | SOURCE DONE — RUNTIME PENDING | Source scan and guards pass; actual OpenAPI and live route absence still open. |

| DO11.01 | Rerun full React tests/typecheck/library/app production build | SOURCE DONE — RUNTIME PENDING | Native verification pending for behavioral acceptance |

| DO11.02 | Rerun .NET restore/build/DI and all affected smoke tests | BLOCKED — RUNTIME | BLOCKED — native environment or acceptance |

| DO11.03 | Rebuild combined setup deterministically and execute fresh SQL | SOURCE DONE — RUNTIME PENDING | Native verification pending for behavioral acceptance |

| DO11.04 | Repeat all 12 source parity/security tests after removal | BLOCKED — RUNTIME | BLOCKED — native environment or acceptance |

| DO11.05 | Repeat all actual form and custom popup/lookup flows | BLOCKED — RUNTIME | BLOCKED — native environment or acceptance |

| DO11.06 | Repeat AppChoices and specialized notification/owner regression | SOURCE DONE — RUNTIME PENDING | Native verification pending for behavioral acceptance |

| DO11.07 | Repeat Grid B++ and Settings regressions | SOURCE DONE — RUNTIME PENDING | Native verification pending for behavioral acceptance |

| DO11.09 | Compare performance with same dataset and concurrent requests | BLOCKED — RUNTIME | BLOCKED — native environment or acceptance |

| DO11.10 | Resolve every failed verification and repeat impacted checks plus final suite | PARTIAL — SOURCE/VERIFICATION | Inherited initialization failures (missing esbuild/fixture) and native builds remain; not new failures in available suites. |

| DO12.05 | Reconcile historical V6 COR and current checklist with actual evidence | PARTIAL — HISTORICAL | Historical V6 tracker not recovered |

## Annex B — Original module acceptance checkpoints

Extracted from verified embedded reports; statuses are historical. Execute outstanding gates and regress previously passed checks on the final source. Original evidence remains in the referenced reports.

### Settings / Preferences — 31 original rows
Source: `docs/settings/Settings_and_Preferences_Verification_Report.md`

| ID | Scenario | Historical status | Evidence / remaining gate |
|---|---|---|---|
| T01 | Exact baseline | PASS | SHA, CRC, 1,904 entries match manifest |
| T02 | Defaults/normalization | PASS | Real TS normalization/default tests; UI separately T07 |
| T03 | A/B isolation, logout/reload | PARTIAL | Storage unit checks pass; live sign-out/reload required |
| T04 | Instance isolation | PASS | Different API/scope key tests and explicit bootstrap |
| T05 | Legacy/malformed/blocked storage | PASS | Unit tests including malformed JSON and inaccessible storage |
| T06 | Anonymous/late old-store writes | PARTIAL | No-key and immutable key tests, source wiring; real store/account lifecycle required |
| T07 | Form UI and validation | BLOCKED | Full React build/browser; actual Save/Cancel/dirty validation not tested |
| T08 | Stale GET/304 | PARTIAL | Baseline simulated reproduction; final mock response tests and source assertion; live HTTP/browser pending |
| T09 | Stale PATCH/DELETE, valid CSRF | PARTIAL | Source guard precedes service; C# and shared-cookie HTTP smoke authored, not executed; DB/outbox pending |
| T10 | Queued writes/delayed responses | PASS | Isolated coordinator tests execute and verify cancellation/no replay; live UI is covered T11/T26 |
| T11 | Account mismatch/recovery | PARTIAL | Existing local expiry wiring inspected; actual stale drafts and second tab runtime pending |
| T12 | Auth/CSRF/role/session changes | PARTIAL | Error distinction unit tests, original security untouched, live authorization pending |
| T13 | Legacy language endpoint | PARTIAL | No current React caller; contract unchanged; live normal behavior pending |
| T14 | Quiet Hours Swagger | PARTIAL | Source contract string/nullable/optional; generated Swagger pending |
| T15 | Quiet Hours validation/reset | PARTIAL | Existing policy unchanged; client time-window tests pass; C#/HTTP validation pending |
| T16 | Exact 11 SQL/policy/client keys | PASS | Seed JSON, policy key extraction, types/options, actual client parser tested |
| T17 | Fresh SQL 2019 level 150/ADMIN | BLOCKED | No disposable SQL/API; existing setup unchanged |
| T18 | Effective precedence | PARTIAL | Exact SQL source reviewed; real default/user/lock tests pending |
| T19 | Unknown/invalid values/transactions | PARTIAL | Source policy and client rejection checks; server/SQL transaction tests pending |
| T20 | ETag/no-op/concurrent writes | PARTIAL | Coordinator ETag/304 tests; SQL/concurrent outbox verification pending |
| T21 | SignalR/storage/reconnect | PARTIAL | Coordinator invalidation tests; real default-signal/SignalR/reconnect pending |
| T22 | Language/date/time/alignment rendering | BLOCKED | Actual UI, EN/HI/time zones pending |
| T23 | Grid defaults/per-grid layout | BLOCKED | Grid and RowVersion 409 runtime pending |
| T24 | Grid switch/access gates | BLOCKED | Existing personal grid assertion retained; live grid/access test pending |
| T25 | Notification quiet hours/security | BLOCKED | Existing delivery unchanged; mandatory delivery/time-zone/overnight runtime pending |
| T26 | Browser UI regression | BLOCKED | Playwright/dependencies/API missing; no screenshots |
| T27 | Previous core features | PARTIAL | 177 broader checks pass including contracts; 11 initialization failures, live smoke pending |
| T28 | Module and BS audit | PASS | Both scripts exit 0 after final changes |
| T29 | Full typecheck/build/.NET | BLOCKED | npm registry/cache, .NET SDK blockers; logs included |
| T30 | Protected files / SQL parity | PASS | All baseline files retained, exact diff allowlist, database/BS/business untouched |
| T31 | Docs and ZIP integrity | PASS (package check documented externally) | English docs, evidence, final archive re-extraction, CRC and hash in external manifest |

### Grids B++ — 70 original rows
Source: `docs/grids/Grids_Verification_Report.md`

| ID | Scenario | Historical status | Evidence / remaining gate |
|---|---|---|---|
| C01 | Exact latest archive SHA-256 and CRC | Passed | Exact baseline manifest SHA-256 matched; ZIP CRC clean. |
| C02 | All 38 GridIds and callers inventoried; reserved IDs not enabled | Passed | 38 rows in inventory TSV; reviewed controller, service, export reader, preferences, SQL wrappers and test callers; IDs 1001/1002/1023 remain absent. |
| C03 | Baseline status, environment and effective limits captured | Partial | Baseline Node suite: 177 passed; 11 initialization failures; effective limits and environment documented. Live performance baseline blocked. |
| C04 | Scope boundaries and AGENTS rules frozen | Passed | AGENTS, approved plan and scope preserved; source diff records changes. |
| C05 | Every seeded GridId has valid explicit execution mode/route | Partial | All 14 persistent seed insert statements explicit; fresh SQL verification authored; execution pending. |
| C06 | Standard source is explicit opt-in, default deny | Partial | AppTables default deny, Standard opt-in and physical source validation checked in source. |
| C07 | Protected roots and IDs cannot be downgraded to Standard | Partial | Reserved-ID guard, protected-root name checks and adversarial SQL fixture authored; runtime pending. |
| C08 | Unregistered/invalid/duplicate GridId and invalid JSON rejected | Partial | API numeric GridId and duplicate/exact-key envelope checks in both SQL entry points; negative execution pending. |
| C09 | Unknown route or route mismatch rejected | Partial | Nine static route families matched to all 32 specialized IDs by test; runtime parity pending. |
| C10 | Arbitrary procedure name from client or unapproved metadata cannot execute | Partial | No dynamic procedure names in dispatcher, fixed validated option, no client-supplied route; real principal test pending. |
| C11 | Wrong root, source count, RowId/table mismatch denied | Partial | Root, key and one-source checks present in SQL and loader; malformed metadata tests require SQL. |
| C12 | Missing/duplicate/nullable/composite/filtered nonunique row key denied | Partial | Physical non-null unique INT, filtered/composite/disabled/hypothetical index rejection in source; actual index cases pending. |
| C13 | Missing/wrong physical column, unauthorized projection denied | Partial | Standard projection type and physical column checks; new fixture includes mismatched type; SQL execution pending. |
| C14 | Invalid soft-delete column fails; valid deleted rows excluded where applicable | Partial | Soft-delete non-null bit validation; fixture has live/deleted rows; parity pending. |
| C15 | Identifiers quoted/validated, inputs parameterized, injection attempts rejected | Partial | QUOTENAME for table/column identifiers and existing parameterized data engine preserved; injection tests pending. |
| C16 | Least-privilege app principal and direct-call bypass tests | Blocked | Actual SQL principal and direct-call grants not available; deployment least-privilege acceptance outstanding. |
| C17 | Query JSON wire casing and schema response parity | Partial | Existing JSON response composition retained; no React source changed; baseline vs runtime response comparison pending. |
| C18 | Chooser default/hidden/column metadata parity | Partial | Chooser schema unchanged; six-root fresh verification and fixture authored; SQL/browser pending. |
| C19 | Distinct values, truncation, filter values parity | Partial | Existing Distinct implementation retained; fixture authored; SQL/API results pending. |
| C20 | Basic and advanced filters, search, null handling | Partial | Existing filter/search engine retained; fixture search authored; full SQL/API/UI parity pending. |
| C21 | Explicit/default sort, stable RowId tie-breaker and pagination | Partial | Existing sorting and pagination retained; fixture pagination authored; SQL/API results pending. |
| C22 | Decimal, large IDs, datetime, offset and localized display parity | Partial | Existing Employee special formatting preserved; Standard bigint/offset type checks added; actual serialization parity pending. |
| C23 | Department/Skill lists converted and verified first | Partial | 1011 and 1012 explicitly registered Standard; source contract pass; runtime query parity pending. |
| C24 | Country/State/City list and lookup distinction preserved | Partial | 1013–1015 Standard; 1017–1018 specialized lookups retained; runtime parity pending. |
| C25 | Employee list, formatting and existing export date field preserved | Partial | 1010 Standard, Employee export date field/catalog untouched; runtime formatting/export pending. |
| C26 | Phone and App Choice conditional promotions justified or retained | Passed | 1003/1008/1009 retained Specialized by conservative approved-plan fallback (no runtime parity). |
| C27 | Owner address directory and owner-scoped data restrictions | Partial | Owner HTTP policy unchanged; specialized address SQL unchanged; negative runtime cases pending. |
| C28 | Document/note/version/deleted/profile context preserved | Partial | Specialized owner/attachment contexts retained; direct core export guards strengthened; live parity pending. |
| C29 | Manager and cascading lookup restrictions preserved | Partial | Manager and cascade predicates retained; runtime lookup cases pending. |
| C30 | Logs viewer authorization, bounded scopes, no-store, timeout and no export | Partial | Diagnostic API/context checks and 10s timeout preserved; direct core export guard added; live scoped/log tests pending. |
| C31 | Users/Roles management gates, protected columns and export denial | Partial | Management API gates unchanged; 1024 allowlist aligned to existing Email seed/SQL; restricted export tests pending. |
| C32 | Session identity and pooled connection context isolation | Blocked | 1026 existing session-context setup retained; connection-pool isolation not executed. |
| C33 | User activity and role membership context/keys preserved | Partial | User activity and membership scope code unchanged; actual SQL/API validation pending. |
| C34 | Notifications 1033–1041 account isolation, sender/recipient filters | Partial | Existing notification owner/recipient/sender restrictions unchanged; static notification tests pass; account isolation runtime pending. |
| C35 | Notification admin publishing flag/role and no-store retained | Partial | Publishing flag/role and no-store source checks preserved; real admin/account tests pending. |
| C36 | Existing legacy CSV export scope/headers/security parity | Partial | Legacy CSV writer/contract retained; future Standard export denied; actual CSV parity pending. |
| C37 | Existing ExportRows CSV/XLSX/PDF streaming contract; restricted grids denied | Partial | Existing streaming reader maintained; approved route restrictions; actual CSV/XLSX/PDF download pending. |
| C38 | Cancel, timeout, error status and logging preserved | Partial | Existing cancellation, logging and errors retained, unknown GridId mapped to 404; API timeout/cancel tests pending. |
| C39 | Existing settings values and effective timeout parity | Passed | Configured existing effective 120/10/30s and legacy 60s preserved; existing 25/250/500/50000 limits documented and options checked statically. |
| C40 | Invalid configuration rejected, supported reload verified in actual host | Partial | Options ValidateOnStart and fixed procedure validation implemented; host reload and .NET options tests not run. |
| C41 | No additional C# metadata round trip for ordinary dispatch | Partial | Source test proves no metadata preflight in ordinary repository dispatch. Network/SQL command trace not available. |
| C42 | Standard catalog read validation equivalent to SQL | Partial | Standard C# loader mirrors root/key/type/soft-delete checks and preserves special rules; actual SQL/catalog parity pending. |
| C43 | Specialized preference contract (including attachment behavior) unchanged | Partial | Specialized allowlists/view exceptions retained, 1030–1032 preference-loader behavior unchanged; API parity pending. |
| C44 | 1024 allowlist discrepancy resolved safely or documented with evidence | Passed | Confirmed 1024 seed projects Email (84704), SQL allowlist permits Email, old C# permits EmployeeId. C# now matches existing approved SQL projection; static assertion passed. |
| C45 | User preference save/reset fresh serializable metadata and If-Match/409 | Blocked | Save/Reset retain serializable metadata, RowVersion/If-Match logic. Actual SQL concurrency tests unavailable. |
| C46 | Current user override, column widths/order/reconciliation preserved | Partial | Resolver source unchanged; account override batched; runtime widths/order/reconciliation pending. |
| C47 | Shared cache excludes personal records/preferences and security decisions | Partial | Only structural read-only GridCatalog cached; no user preference, security or rows cached; real account tests pending. |
| C48 | Cache scope includes application/database/grid/version; no cross-DB reuse | Partial | Hashed connection/server/database + grid and version key implemented; SQL-free cache smoke authored but SDK absent. |
| C49 | Cold/warm, version change, eviction, TTL and disable behavior | Partial | TTL, disable, bound and version logic present; actual .NET cache tests not run; cache disabled in shipped config. |
| C50 | Concurrent misses coalesce, bounded memory/locks | Blocked | 64 fixed lock stripes and bounded cache source; actual concurrency/memory measurement blocked. |
| C51 | Failed/canceled fill not retained; no stale unauthorized response | Partial | Cancellation/failure/mismatch not cached by source; .NET fault and cancellation smoke unexecuted. |
| C52 | Cross-instance/version refresh and protected reclassification rejected | Blocked | Authoritative version/source check per preference read and schema version policy documented; multi-instance actual verification blocked. |
| C53 | Preference read round trips reduced without weakening active-user check | Partial | Effective preference read batch plus catalog miss replaces four original commands; network traces and transaction overhead pending. |
| C54 | React schema-version refresh, hidden/removed column reconciliation | Blocked | React schema refresh source unchanged; actual browser reconciliation unavailable without API/DB. |
| C55 | Existing grid, toolbar/custom search, navigation and lookup UI parity | Blocked | Existing React list/search/navigation/lookup unchanged; live browser parity blocked. |
| C56 | Account-switch and notification cache isolation retained | Blocked | Previous account switching and notification cache source unchanged; real multi-account testing blocked. |
| C57 | Localization/layout/BS control compliance; module audit | Partial | Module audit 15 primary + 2 embedded; 572 BS consumer files, 0 violations. Actual browser localization/layout pending. |
| C58 | New neutral registered grid works without shared engine rebuild | Blocked | Guarded neutral SQL fixture authored outside Combined setup; no real execution or independent API/UI proof. |
| C59 | New grid cannot expose protected root/columns or unsupported export | Partial | Source prevents protected IDs/unapproved roots and new exports; fixture contains negative cases; execution pending. |
| C60 | Registration change and version bump visible without API rebuild | Blocked | Version bump fixture authored; runtime proof of metadata-only refresh unavailable. |
| C61 | Fresh SQL setup incl. administrator bootstrap on SQL Server 2019/150 | Blocked | Fresh setup generated, SQL-only bootstrap retained. SQL Server 2019/150 instance absent; fresh installation not executed. |
| C62 | Combined_Setup.sql deterministically generated; no migration/PowerShell | Passed | Combined_Setup.sql regenerated twice; equal SHA-256, no new migrations/PowerShell, fixture excluded. |
| C63 | Client full typecheck/build and targeted + broad tests | Partial | 13 focused source contract tests pass; broad 190 pass, same 11 baseline init failures. npm ci offline ENOTCACHED; typecheck/build attempted and blocked by missing dependencies. |
| C64 | .NET restore/build and applicable smoke tests | Blocked | .NET SDK absent; restore, build, cache smoke, and SQL/API smoke not executed. |
| C65 | Baseline vs final latency/CPU/reads/round trips/cache results | Blocked | No baseline or candidate SQL/API benchmark; cache disabled; measurement plan supplied. |
| C66 | New failures fixed and rerun; inherited blockers distinguished | Partial | Initial obsolete notification switch assertion fixed to validate new route and ownership. Final 190 passes; 11 inherited initialization failures remain; full rerun blocked. |
| C67 | Roles/permissions/other deferred work and generator unchanged | Passed | All 1,929 baseline files retained; no React app/library or business module source modified; Roles/Permissions/Code Generator untouched except required registration seed changes. |
| C68 | English guides, registration inventory, progress and exact file paths | Passed | Approved plan, English developer/user/generator/performance guides, inventory, source diff, progress and report included. |
| C69 | Final archive extraction, checksum, complete source and no secrets/fixtures | Passed | Final package verification performed by post-package CRC and per-entry SHA-256 comparison; see external manifest. |
| C70 | All previous checkpoints re-reviewed; honest source/runtime release status | Passed | All 70 requirements independently classified below; blocked and partial items not promoted to Passed. Release remains source candidate. |

### Reusable relationships — 28 original rows
Source: `docs/architecture/SmartOffice_ReusableCore_Relationship_ImplementationReport.md`

| ID | Scenario | Historical status |
|---|---|---|
| T01 | Fresh empty DB + ADMIN setup | BLOCKED — live execution required |
| T02 | Create Employee | BLOCKED — live execution required |
| T03 | Employee Phone CRUD and FK | BLOCKED — live execution required |
| T04 | Phone parent deletion | BLOCKED — live execution required |
| T05 | EMP owner lookup / generic type registry | BLOCKED — live execution required |
| T06 | Owner IDs 101 under EMP and test second type | BLOCKED — live execution required |
| T07 | Missing / partial / extra / duplicate scope | BLOCKED — live execution required |
| T08 | Unknown/disabled type, missing owner, invalid/too-long key | BLOCKED — live execution required |
| T09 | Address standalone and section CRUD | BLOCKED — live execution required |
| T10 | Address global list, filters, distinct, export | BLOCKED — live execution required |
| T11 | Documents upload, batch/idempotency, metadata update | BLOCKED — live execution required |
| T12 | Document file replacement/version history | BLOCKED — live execution required |
| T13 | Document delete/restore/download/version content | BLOCKED — live execution required |
| T14 | Notes create/read/patch | BLOCKED — live execution required |
| T15 | Read-only grant vs owner vs explicit deny | BLOCKED — live execution required |
| T16 | Export all formats and selected IDs | BLOCKED — live execution required |
| T17 | Grid profile versions / Employee files | BLOCKED — live execution required |
| T18 | Owner delete vs create/patch concurrency | BLOCKED — live execution required |
| T19 | Fast context switch, dirty form, dialog close | BLOCKED — live execution required |
| T20 | GridId, toolbar, section metadata, localization | BLOCKED — live execution required |
| T21 | Country→State→City | BLOCKED — live execution required |
| T22 | Department/Skill CRUD | BLOCKED — live execution required |
| T23 | User role assignment, login, claims and session refresh | BLOCKED — live execution required |
| T24 | Notification grids 1039–1041 / logs / unrelated grids | BLOCKED — live execution required |
| T25 | Source architecture audit | Source audit passed; standalone extraction not tested |
| T26 | BS controls, theme, layout | Static controls audit passed; visual/layout runtime blocked |
| T27 | Fresh combined rebuild and packaging | Rebuild and package integrity passed; live setup blocked |
| T28 | Second test-only owner full flow | Test-only fixture and smoke harness prepared; SQL/HTTP execution blocked |

### Notification independence — 38 original rows
Source: `docs/architecture/Notification_Independence_ImplementationReport.md`

| ID | Scenario | Historical status | Evidence / remaining gate |
|---|---|---|---|
| NT01 | Fresh SQL Server 2019 database + Combined_Setup | BLOCKED / not run | Canonical Combined SQL regenerated twice, identical SHA-256; SQL execution unavailable. |
| NT02 | Initialize and verify ADMIN, login | BLOCKED / not run | Admin initialization and verification files byte-identical; login not run. |
| NT03 | Base-only test DB/composition without Employee/Department | BLOCKED / not run | New NotificationIndependence.SqlSmoke builds an isolated canonical subset, but it is not compiled or run. Full base-only HTTP/grid/browser proof remains outstanding. |
| NT04 | Independent non-employee activated user | BLOCKED / not run | Source common eligibility and isolated test provided; SQL/API not run. |
| NT05 | Disabled/unactivated/sign-in-disallowed user | BLOCKED / not run | Source eligibility and push candidate check; test fixture covers blocked/pending accounts; runtime not run. |
| NT06 | Employee create -> auto User, deactivate/reactivate | BLOCKED / not run | Employee lifecycle source preserved except event emission and generic transaction check; runtime not run. |
| NT07 | HR Department/Manager selectors and role/user union | BLOCKED / not run | HRMS audience SQL preserved in trusted integration; source contract tests pass. |
| NT08 | Unknown/unregistered/malformed selector and mutually exclusive AllActive | BLOCKED / not run | Unmapped JSON members rejected, registration check and base-only rejection tests added; live API not run. |
| NT09 | Audience cap / selected count / empty list | BLOCKED / not run | Source limits unchanged; static assertions, no live selection tests. |
| NT10 | Delegated sender positive HR case | BLOCKED / not run | Trusted HRMS sender/recipient restrictions retained; no runtime. |
| NT11 | Delegated sender role revoked or team changed after preview | BLOCKED / not run | Role/team recheck retained in lookup/publish SQL; no concurrent runtime test. |
| NT12 | Admin flag and authorization checks | BLOCKED / not run | Flags false, ADMIN allowlists preserved; source contract tests pass. |
| NT13 | Manager changed, unchanged, no manager/actor self | BLOCKED / not run | Manager event trigger remains Employee-side; actor suppressed; no live event test. |
| NT14 | Employee transaction rollback | BLOCKED / not run | Writer borrows existing transaction; no rollback test run. |
| NT15 | Generic system event for test entity with same ID as Employee | BLOCKED / not run | Generic optional related snapshot and writer supplied; no actual event execution. |
| NT16 | Related entity removed / notice without related entity | BLOCKED / not run | No business FK and generic display snapshot; SQL history not run. |
| NT17 | Idempotent publish retry and conflicting EventId | BLOCKED / not run | Existing publish command hash retained, isolated fixture includes retry; SQL not run. |
| NT18 | Scheduled start/expiry and UTC/local timezone validation | BLOCKED / not run | Schedule code unchanged, no runtime/DST verification. |
| NT19 | Normal/broadcast/warning and critical policy version | BLOCKED / not run | Existing policy logic retained; static policy tests pass. |
| NT20 | Employee module write lock | BLOCKED / not run | Route registration and generic transaction guard present; runtime blocked. |
| NT21 | New registered test module lock | BLOCKED / not run | New isolated Inventory module test fixture provided; not compiled or run. |
| NT22 | Application write lock | BLOCKED / not run | Existing application gate and read-only POST exceptions retained; static tests pass. |
| NT23 | Full lock and administrator recovery | BLOCKED / not run | Strict lock policy, ADMIN rejection and recovery paths retained; runtime blocked. |
| NT24 | Legacy gate switch on/off and CLI legacy publish | BLOCKED / not run | Configured legacy module and old flag fallback, CLI module default retained; no CLI runtime. |
| NT25 | Unknown/missing module scope | BLOCKED / not run | Unknown module codes rejected by server, case-insensitive path resolution and code collision checks; not live tested. |
| NT26 | Recipient-only inbox/action/history | BLOCKED / not run | Existing scoped inbox/action/history SQL unchanged apart from projection; isolation fixture not run. |
| NT27 | Sender/admin detail and recipients grids | BLOCKED / not run | Sender/admin predicates unchanged; static tests pass. |
| NT28 | Grid 1033–1041 query/chooser/distinct | BLOCKED / not run | Grid projection and allowlists updated, IDs preserved; live query not run. |
| NT29 | Notification export paths | BLOCKED / not run | Export prohibition retained and checked by contracts; live endpoint not tested. |
| NT30 | Read/seen/click/ack/postpone/close/withdraw/remind/release | BLOCKED / not run | Lifecycle code retained; no runtime state transition verification. |
| NT31 | Draft save/restore/discard/revision conflict | BLOCKED / not run | Unavailable selector and scope blocked; original draft revision tests pass; browser flow not run. |
| NT32 | SignalR reconnect, multiple tabs and accounts | BLOCKED / not run | SignalR relay unchanged except shared API URL alias; connection suite blocked by missing esbuild. |
| NT33 | Web Push subscribe/unsubscribe and delivery | BLOCKED / not run | Worker tests executed successfully for branding/privacy/account selection; full Web Push/HTTP/desktop delivery not run. |
| NT34 | Quiet hours and preferences changes | BLOCKED / not run | Quiet hours and preference contracts retained; .NET runtime test blocked. |
| NT35 | Outbox retry/replay/maintenance/purge | BLOCKED / not run | Outbox and maintenance paths retained; actual replay, lease, purge not tested. |
| NT36 | React layout / localization / BS controls | BLOCKED / not run | Module structure and BS Controls audits pass; TypeScript syntax passes; full build/browser blocked. |
| NT37 | Protected modules regressions | BLOCKED / not run | 377 protected source files and 32 direct Phone files byte-identical; runtime regression not run. |
| NT38 | Build + packaging | BLOCKED / not run | 145 client checks passed; 12 suite startup blockers identical to baseline. SQL regeneration reproducible. Full React and .NET builds blocked; package integrity checked separately. |

### Logging independence — 42 original rows
Source: `docs/architecture/ApplicationLogging_Independence_ImplementationReport.md`

| ID | Scenario | Historical status | Evidence / remaining gate |
|---|---|---|---|
| A01 | Valid identity | Runtime pending | Identity factory and registration contract passed; Logging.Smoke not runnable. |
| A02 | Invalid identity | Runtime pending | Startup validation and explicit negative smoke cases authored; .NET execution blocked. |
| A03 | Legacy viewer setting | Runtime pending | Conflict check and explicit matching/conflict smoke cases authored; .NET blocked. |
| A04 | Rename display name | Runtime pending | Code independent of Name; DB rename verification pending. |
| A05 | Sync logging | Runtime pending | Sync stamp and sink contract passed; .NET/SQL smoke blocked. |
| A06 | Async logging | Runtime pending | Async stamp and sink contract passed; .NET/SQL smoke blocked. |
| A07 | Caller spoofing | Runtime pending | Both sinks stamp code; forged input cases authored; execution blocked. |
| A08 | Preparation failure | Runtime pending | Both emergency branches stamp code; malformed-context smoke authored, blocked. |
| A09 | Level and method tracking | Runtime pending | Existing filters and tracking unchanged; Logging.Smoke blocked. |
| A10 | Correlation | Runtime pending | Existing correlation path unchanged; existing HTTP smoke blocked. |
| A11 | SQL outage | Runtime pending | Existing timeout/retry unchanged; real refused SQL test blocked. |
| A12 | Dual sink failure | Runtime pending | Lazy scoped path resolution keeps errors inside fallback try/catch; smoke blocked. |
| A13 | JSONL and rollover | Runtime pending | Existing rollover/concurrency plus adjusted scoped directory tests; .NET blocked. |
| A14 | Cross-app file isolation | Runtime pending | Shared scoped path contract passed; sibling cleanup test blocked. |
| A15 | Legacy/unrelated files | Runtime pending | Legacy flat path not enumerated; dedicated smoke authored, blocked. |
| A16 | SQL write/read consistency | Runtime pending | Writer/viewer code contracts passed; real SQL/HTTP blocked. |
| A17 | Scoped watermark | Runtime pending | Scoped watermark contract passed; foreign larger ID fixture authored, blocked. |
| A18 | List and summary | Runtime pending | Existing TVF app scope and suppression unchanged; SQL/HTTP blocked. |
| A19 | Detail/reference | Runtime pending | Existing scoped detail/ref predicates; isolated foreign detail fixture blocked. |
| A20 | Related request/timeline | Runtime pending | Related request SQL scoped; same-ID fixture blocked. |
| A21 | Token cross-app | Runtime pending | App-bound protector and explicit comparison contracts passed; cross-app smoke blocked. |
| A22 | Invalid token | Runtime pending | Existing expiry/user/kind guards retained; tampered/invalid smoke blocked. |
| A23 | Grid scope forgery | Runtime pending | Existing single protected context guard reviewed; HTTP forgery testing pending. |
| A24 | Grid query/chooser/distinct | Runtime pending | Existing grid core/wrapper unchanged; SQL/HTTP blocked. |
| A25 | Access controls | Runtime pending | Existing operator guard unchanged; live HTTP tests blocked. |
| A26 | Diagnostic export | Runtime pending | Existing diagnostic grid export restrictions unchanged; HTTP blocked. |
| A27 | Query boundaries | Runtime pending | Existing date, page, bigint, detail limits retained; .NET/SQL/HTTP blocked. |
| A28 | Purge isolation | Runtime pending | Scoped purge contract passed; real SQL fixture blocked. |
| A29 | Purge limits | Runtime pending | Argument validation and bounded loop reviewed; invalid-code SQL fixture blocked; exact cutoff/batch-limit runtime acceptance still pending. |
| A30 | Maintenance path | Runtime pending | Early identity before cleanup and maintenance contract passed; real maintenance blocked. |
| A31 | Client error | Runtime pending | Diagnostics and React client error paths unchanged; HTTP/UI blocked. |
| A32 | API exception | Runtime pending | Existing middleware/handler unchanged; real HTTP smoke blocked. |
| A33 | Sensitive data | Runtime pending | Known quoted/header masking and sanitize-before-truncate implemented; .NET security tests blocked. Redaction is best effort. |
| A34 | Read-only React | Runtime pending | Read-only source and structure tests passed; browser pending. |
| A35 | Layout and controls | Runtime pending | 572-file controls audit passed; responsive browser verification pending. |
| A36 | Notification default | Runtime pending | Notification fallback contract passed; name/override smoke blocked. |
| A37 | Notification regression | Runtime pending | Notification contract tests passed; full delivery/lock SQL/HTTP blocked. |
| A38 | Base-only logging | Runtime pending | Isolated real SQL fixture authored (repository-level only); SQL and full base-only HTTP not executed. |
| A39 | Fresh database | Runtime pending | Combined SQL regenerated twice; fresh SQL execution blocked. |
| A40 | Protected modules | Runtime pending | 1386 protected source/schema/workbook files unchanged; live regression pending. |
| A41 | Build and package | Runtime pending | SQL rebuild reproducible and ZIP verified during packaging; full React and .NET builds blocked. |
| A42 | Re-audit | Review passed | All 42 rows mapped to evidence and blockers; re-audit and ZIP integrity verified. |

## 7. Work Mode handoff instruction

> Open the latest cumulative SmartOffice source and this living Master Runtime Verification & Pending Source Cleanup Register. Reconcile the latest module checklists and source hashes first. Provision a genuine isolated runtime where feasible; follow the master phases sequentially. Execute every outstanding original acceptance row, not only the high-level summary. Fix defects without rewriting working features or introducing unrelated changes. Apply legacy backend retirement only with confirmed contract clearance and successful parity, then re-run full regressions. Retain exact test evidence, screenshots and remaining blockers. Final delivery: latest cumulative ZIP, updated master register, original checklist status and evidence, actual source/runtime release classification. No false PASS or production certification.


## Revised V2 source-closure addendum (2026-11-30)

Source changes executed; old standard Lookup definitions and duplicate AppChoices presentation path now removed. Preserve existing generic custom providers, choice manager/provider/CRUD and independent Lookup Search. Earlier instructions to retain obsolete standard module definitions or rollout flags are superseded only for the eight removed adapters and three retired switches. All old open gates remain. See `docs/dropdown-options/Final_Source_Closure_V2_Report.md`, `Revised_Final_Source_Closure_Checklist_V2_Verified.csv`, `Original_121_Reconciliation_V2.csv` and evidence logs. Source: 72 focused pass, 216 broad pass/11 inherited failures; BS 21 pass/2 inherited failures/2 skip; 37 changed TS/TSX syntax checks and 195 relative imports pass. Native typecheck attempted and blocked by missing dependencies. 452 server and 145 database files unchanged.

- [ ] **MR043 — Independent control triggers.** Native test default local and external server search (code/name mismatch, min length, clear/reopen, keyboard/focus), custom arrow content including existing GridId, and separate Three-line/Lookup Search. Assert no redundant central or grid queries; explicit null/trailingAction, manual/custom providers, numeric/string/multiple selection and selected label behavior.
- [ ] **MR044 — Permanent Lookup action migration.** Exercise seven actual LKP fields, including Employee Search Form 2, six original GridId popups, selected/active/parent context, caller label, custom inline/picker override, nested specialized Notification provider and existing generic editor capability. No old module manual picker reads.
- [ ] **MR045 — Preserve full AppChoices management.** Exercise existing Three-line manager for id/name/code including add/edit/activate/deactivate/delete, usage protection, correct grid/choice identity, toast, retry, selected value, close/cancel/Escape/focus, busy failure, stale caller/account and save-then-cancel behavior. No duplicate popup or refresh. Compare against historical baseline.
- [ ] **MR046 — Entity management.** Test Department/Country/State/City/Role registered actions, actual State Country and City State controls, disposable CRUD, normal validation, server errors, rowVersion conflict, selection-only custom component, active/inactive rows, parent lock/filter/cascade, delete protection, no implicit selection after save, committed refresh, role operator/nonoperator, stale-account/parent/record and nested confirmation behavior.
- [ ] **MR047 — Test fixture and no rollout switches.** Execute dedicated authenticated test HTML and standalone custom arrow fixture, actual consumer smoke (Employee, Employee Search Form 2, State, City, Phone, User Role and Document); real cold Department/Role fixture batching and warm/retry/performance. No production pilot/flags or retired lookup definitions/presentation symbols. Test fixture remains separate from production routing.
- [ ] **MR048 — Native compile and complete regression after V2.** Restore actual npm and .NET toolchains, build library/client/server, recover original metadata fixture and fix inherited startup failures/skips, execute all 217 reconciled entries and original runtime gates; resolve confirmed in-scope defects and rerun. No synthetic evidence.
- [ ] **MR049 — Final rollout and external migration.** Verify prior removed routes and permanent central default, external consumers and production-like integration, all four flows in complete application, browser screenshots and actual SQL/performance evidence. Reconcile original V6 historical ledger if recovered. Do not declare production readiness until all applicable gates pass.


## 30 November 2026 — Acceptance recovery follow-up (MR048–MR049)

- Recovered exact original historical AppColumn V2 JSON fixture and two reference helpers. Current test now passes 13/13. Historical helper CLI is not a current Code Generator; do not execute it.
- Dependency-free notification connection and selected-return-path tests use the installed TypeScript compiler and preserve assertions (4 pass). Shared local TS loader is test-only. Library grid contract test uses actual local modules; field-error test now asserts the current preference resolver and both boolean values.
- Fresh full application regression: **233 passed, 8 failed initializations** (esbuild missing). Focused DropdownOptions: **72/72**. Library: **23 passed, 0 failed, 2 conditional Contact-baseline skips**. Module structure and 568-file BS audit pass. Combined SQL rebuild byte-for-byte unchanged.
- **MR048 remains OPEN:** `npm ci --offline` failed (296/317 locked remote tarballs missing); registry DNS failed. Native typecheck exit 2, app build exit 1, library build exit 127, .NET info/build and sqlcmd exit 127. Restore actual locked packages/SDK/SQL Server, rerun all tests including eight blocked files, build and run browser/API tests. Do not use fake type declarations or skip tests to manufacture success.
- **MR049 remains OPEN:** recovered original 18 COR rows and 43 scenario procedures under `historical/optionsource-v6`; crosswalks under `acceptance-recovery`. Original 162/270/20 ledgers still missing. Preserve exact historical IDs if recovered; do not substitute reconstructed counts. External consumer and all native security/performance/CRUD flows remain pending.
- Earlier source implementation and backend/database are unchanged in this follow-up. The .NET negative-result smoke was reviewed: its failure assertion throws base `Exception`, not the caught `InvalidOperationException`, so the suspected self-catching flaw is not present; no change made.
- Re-run sequence: see `acceptance-recovery/Acceptance_Recovery_Report.md`. Update this register only with observed results, and preserve all other existing open MR entries.


## 30 November 2026 — Record Previews source candidate (RP00–RP08)

Source ownership moved into Employee; existing generic preview framework and GridId integration retained. All 59 checklist rows reviewed in `../record-previews/Verified_Implementation_Checklist.csv`. Evidence is under `record-previews/`. Focused 86/86 (72 protected + 14 new); broad 247 pass, 8 inherited esbuild startup failures; library 23 pass, zero fail, 2 inherited skips; 17/17 module audit; 566 BS-control consumer files, zero violations; 22 changed TS/TSX syntax and 68 relative imports, zero errors; dependency-free TS strict check pass. 194 protected source/database files unchanged including all 145 DB files. Existing MR048/MR049 and all earlier open items remain open.

- [x] **MR050 — Native builds and compiled repository contracts.** Install actual locked packages, run full TypeScript, BS library and React builds, .NET restore/build, run Architecture.RepositoryContracts.Smoke (43 ports with Employee GetPreviewAsync). Rerun eight blocked test files; no fabricated declarations or skips.
- [ ] **MR051 — Fresh SQL and explicit preview API.** Execute existing SQL-only fresh DB setup, verify real lightweight parameterized Employee projection, positive canonical ID, exactly one view, invalid/duplicate query, missing/inactive records, cancellation, structured 400/404 and private/no-store, unmatched route 404 and unsupported method 405. Check Swagger exposes one GET with correct document/problem schemas, existing auth/CRUD intact.
- [ ] **MR052 — Existing consumers and custom content.** Exercise Employee grid 1010/83702 and Phone grid 1003/83202 (Employee FK, not phone row ID); same identity and payload, Name/Employee Code/Email, open full record where configured, no false icon for wrong surface/grid/column/key, independent test-only arbitrary TSX and empty registry fixture, string-column integration.
- [ ] **MR053 — UI/keyboard/visual parity.** Test click, hover modes, 450ms dwell and 180ms grace, touch, keyboard, focus return, Escape/outside, route/scroll/hidden/anchor removal, loading/error/retry, long content, positioning, responsiveness and theme/locale. Preserve standard fields/custom/related-list/summary capabilities and screenshot baseline comparison.
- [ ] **MR054 — Prefetch and cache lifecycle.** Actual off (zero speculative requests), intent and visible-limited modes, 200ms delay, max 2 concurrent and 5 new per view, 60-second freshness/denial cooldown, saveData/hidden suppression, canceled work, failed starts, shared RTK visible/warm transport, Strict Mode and stale completion/selection. Employee/Phone same cache, mutation invalidation after committed changes, no duplicate requests, no unrelated global cache reset. Measure actual HTTP and SQL counts, payload, cold/warm timing.
- [ ] **MR055 — Security and isolation.** Unauthorized and notification lock tests incl configured Employee module restriction on retained URL, account/session/base/scope switches, stale response blocking, no sensitive fields or cross-account cached records, request cancellation and safe errors.
- [ ] **MR056 — Post-retirement regression and external consumers.** Confirm no obsolete catch-all backend, separate repository/DTO/DI, OpenAPI provider or demo path in active code. Valid URL unchanged; verify consumers that relied on former unsupported-path/method error envelope. Run existing DropdownOptions/AppChoices/Lookup/Grids/CRUD regressions.
- [ ] **MR057 — Final acceptance.** Revisit all 59 exact RP rows; fix any defects found, rerun affected tests then full suite, update register and checklist with real evidence. Source closure is not native acceptance. No Record Preview DB migrations or new business previews are authorized by this milestone.


## 30 November 2026 — Toolbar source candidate (TB00–TB08)

Single flow: developer registration is primary; sparse database visibility overrides never add an unregistered action. Existing page/section renderers and handlers retained. Removed source-mode switch; existing two routes now return typed overrides, 200 empty when no rows. Fresh schema adds IsVisible; no migration or permission implementation. Scope inventory: 15 modules, 49 leaves, 35 shared page scopes, 14 page-owned layouts, 16 managed section scopes, 13 custom identities, 38 seeded scopes matched. Original positive seed rows remain; absent records inherit defaults. 130 selected tests passed, broad 259 passed/8 inherited esbuild initialization failures, BS 23 passed/0 failed/2 conditional skips; 17 module checks, 570 BS consumers/0 violations, 42 TS/TSX syntax checks, 244 relative import checks. Native toolchains still unavailable. All prior MR entries preserved.

- [ ] **MR058 — Native builds, fresh SQL and API.** Install actual locked npm and .NET dependencies; run full typecheck, library/client/server build and repository smoke; execute matching Combined_Setup.sql on a new empty SQL Server 2019 compatibility-150 database, verify IsVisible/default/uniqueness; test both retained routes, positive/empty/false/all-hidden/malformed scopes, SQL cancellation and parameterization, OpenAPI response shape and external clients.
- [ ] **MR059 — Page toolbar scopes.** Exercise all 35 shared page scopes and verify 14 page-owned layouts stay independent; toggle known/unknown/default/all-hidden actions using disposable SQL, re-enter/reload, check quick actions and All Menu, actual handlers, selection/disabled/read-only behavior, active custom search clear, global search unchanged, no new action from unknown IDs. Compare seed/default deltas, including Print in existing Employee Phone/Postal sections.
- [ ] **MR060 — Section and custom scopes.** Exercise all 16 registered sections and 13 custom identities, Employee sections, AppChoiceGroup, User/Role, notifications and document lifecycle; test scope isolation, aliases, dirty/busy/confirm and existing authorization; check draft local toolbar layout; classify any additional live-only section and fix if required. Restore overrides after tests.
- [ ] **MR061 — Session/error/security.** Test account switches, stale response/abort, concurrent transitions, malformed and unavailable API, 401/403/423, notification lock, no visibility expansion or unauthorized server operation; presentation-only policy, no new permission module.
- [ ] **MR062 — Visual and request evidence.** Measure real HTTP counts on mount, rerender, refresh/re-entry; no duplicate loops or cross-session leakage. Check responsive widths, All Menu, keyboard/focus, theme, locale, actual screenshots, no extra toolbar. Compare actual existing layout/behavior with baseline.
- [ ] **MR063 — Final acceptance.** Restore eight blocked inherited suites and run full regression including prior Grids, DropdownOptions, Record Previews; verify every exact 57 TB checklist row with native evidence, fix actual defects and rerun; reconcile external API clients and all earlier open gates. Source candidate is not production acceptance.


## 30 November 2026 — Exports source candidate (EX00–EX08)

Existing writers, canonical file pipeline, SQL grid engine, local exports and Print retained. Ten list and five owner GridIds now explicitly registered for CSV/XLSX/PDF streaming. Source capability/toolbar intersection, localized headers, owner/session snapshot and safe filenames integrated. 62 checklist rows reviewed. 10/10 new tests; broad 269 passed, eight inherited esbuild initializations failed; BS library 23 passed, two inherited skips; 17 module checks; 572 TS/TSX consumers, zero violations. 21 changed TS/TSX/declarations parsed, 106 relative imports, zero errors. Native builds blocked. No actual files generated. Legacy JSON CSV endpoint, SQL Export and related exports intentionally retained pending parity/external acceptance.

- [ ] **MR064 — Native builds and fresh SQL.** Restore locked dependencies, strict TS, BS/client/server build, P13/P14 smoke. Execute matching Combined_Setup.sql on fresh SQL Server 2019 compatibility 150; SQL-only admin bootstrap; no migrations. Verify real schema capabilities and owner wrappers. EX02.07, EX07.02–04.
- [ ] **MR065 — Ten list exports.** Run grid-export.smoke.cjs with disposable SQL and PTS_TEST_DISPOSABLE_SQL=1, every format and scope for 1003,1004,1008–1015; verify selected/all matching, search/advanced/custom criteria, sort, stored visible columns and order, localized/raw headers, Employee inclusive local dates and 50,000-row ceiling. EX05.01, EX05.04.
- [ ] **MR066 — Owner sections.** Test 1005,1006,1007,1019,1020 all formats/scopes, correct owner context, selected IDs across owners, missing/malformed/unauthorized owner and group, directory denial; run documents-notes.smoke.cjs. Compare old/new CSV bytes with real data. Verify no unrelated sections became exportable. EX02.01–06, EX05.02–03.
- [ ] **MR067 — UI and Toolbar.** Live Page/Section toolbar quick actions and All Menu, custom override hide/show, Options cannot bypass hidden formats, selection across pages, page/owner/account transitions, cancellation, full lock, focus/keyboard/theme/localization, no duplicate downloads. Capture actual screenshots. EX04.03–10, EX05.05.
- [ ] **MR068 — Security and direct requests.** 401/403/423, antiforgery, owner/account scope, invalid GridId/format/filter/column/timezone/duplicate keys/oversized input, denied picker/admin/diagnostic/attachment/notification and unknown routes; verify no leakage, SQL parameterization, no-store and trusted headers. EX03.01–02, EX07.06.
- [ ] **MR069 — Native file integrity and performance.** Parse real CSV BOM/CRLF/quoting/Unicode/formula safety and actual XLSX cells/types; PDF content/pages/fonts/wide tables; 0/1/many/50k/50k+1 records, elapsed time, memory/temp disk, SQL and HTTP counts, cancellation/concurrency/Chromium disposal, filenames/MIME/response completion. EX03.03–10, EX07.05–07.
- [ ] **MR070 — Legacy retirement gate.** Keep `/api/grids/export`, JSON CSV contract including explicit ColumnIds, GridQueryProvider path, SQL Export, related Phone/Address endpoints, tests and docs until full native parity and external/direct SQL consumer migration are confirmed. Resolve any old/new differences explicitly; remove the full redundant chain only if the gate passes, regenerate SQL and rerun regression. EX05.06, EX06.01–05.
- [ ] **MR071 — Final acceptance.** Restore eight inherited esbuild suites and two conditional BS skips where applicable; run full native integration and earlier open MR001–063, reconcile all exact 62 EX rows with evidence, fix actual defects, verify OpenAPI and deploy readiness; update master progress. Source candidate is not final production acceptance. EX07.08, EX08.03–05.


## 1 December 2026 — Diagnostics source candidate (DG00–DG08)

Existing health/readiness, connectivity, BS warning, notification locks, error boundaries and logging infrastructure retained. Generic health role field, exact anonymous probe cookie bypass, four-second linked readiness deadline, caller cancellation, no-store, response JSON validation and ordinary probe log suppression implemented. Browser reporter now session scoped, byte-bounded and uses the existing failure contract; authenticated recovery requires matching account JSON and permits foreground retry. Existing error references retained; no fabricated browser reference. Two stale focused assertions and one inherited scroll whitespace assertion corrected with stronger source checks. 21/21 focused baseline regression and 7/7 new tests; full available *.test.cjs + *.contract.cjs 289 passed, eight inherited esbuild initialization failures. BS library 23 passed, two skips; module 17/17; BS 572 files/zero violations. 52 exact rows reconciled. Locked npm tarball unavailable offline, registry DNS unavailable, dotnet and sqlcmd absent; Chromium alone is not a running app. All MR001–071, including EX legacy retirement gate, remain open as previously recorded.

- [ ] **MR072 — Health/readiness and probe logging.** Reuse MR009/MR034. Run real API/SQL stop, timeout and restore with/without cookies (exact anonymous probe only, no SQL session validation or logout); check process-only 200 JSON, readiness 200/503, no-store, caller cancellation vs deadline, malformed/proxy HTML/redirect responses, six-second combined budget, retry delay, ordinary probe log suppression and unexpected exception evidence. Measure request/log counts, real duration and no false recovery. DG01.01–06, DG07.02.
- [ ] **MR073 — Browser reporting and security.** Reuse MR014/MR021. Exercise root/router/page errors and rejected promises, arbitrary error code vs expected API failure, 5/min and 60s dedup, 3s transport deadline, UTF-8 16KiB, session change, stale completion, no recursive reporting; actual auth, CSRF, 401/403/429, oversized request 413, reporting disabled, actor from server, no token/stack leak in response. DG02.01–07, DG04.02, DG05.03, DG07.03.
- [ ] **MR074 — Authenticated recovery and notification lock.** Reuse MR011/MR034. Confirm matching authenticated account JSON before safe-read refresh; retry failed confirmation on foreground, handle stale revision/unmount, single warning, no write replay or dirty form reset, actual list/read-only refresh, account preferences and notification refresh. Full Application Lock must remain non-dismissible/non-postponable across disconnect and browsers, server lock enforcement maintained; separate write-lock review; actual UI, focus, localization and screenshots. DG03.01–08, DG05.04, DG06.01–02.
- [ ] **MR075 — Logging integrity, performance and final acceptance.** Reuse MR006/MR015/MR041 and MR069. Restore locked dependencies, full builds and fresh SQL-only setup; run inherited eight suites, .NET logging/independence/application logs smoke, redaction, request/trace correlation, DB primary/file fallback/dual failure/retention, cancellation, streamed response abort and previous module regressions. Record real log volumes, latency, security and evidence. Reconcile all 52 DG rows after defect resolution; no production acceptance from isolated tests. DG04.01–06, DG05.01–05, DG06.03–06, DG07.01–06, DG08.03.

## 1 December 2026 — final acceptance execution, run 03

All 342 application source/unit/DOM contract tests execute and pass; inherited eight missing-esbuild suites restored. SQL-free .NET smoke compilation uncovered stale test fixtures: P08 reflected EmployeeChanges properties against the enclosing command and cleared its row fixture before the valid PATCH; P13 expected three calls after adding a fourth query; Logging smoke used a foreign authentication scheme for a local operator allowlist. Corrected fixtures retain all assertions; Logging adds an explicit foreign-identity denial. P08 28 checks, P13 14 checks, Logging 66 checks pass after correction. Other independent compiled suite results and initial failures are retained under `final-acceptance-20261201/dotnet-smokes/`.

SQL Server 2019 15.0.4510.2 startup repeatedly fails with native SIGSEGV after dynamic lock allocation on this managed Debian 13 host, before accepting connections. CPU affinity and a 3 GiB test memory limit did not resolve it. Package dependencies and sqlcmd were installed; further compatible Ubuntu 20.04 ABI setup is being attempted. No application database created and no business database accessed. SQL 2022 fallback was rejected by automatic approval review because of the SQL Server 2019 constraint; it is not used as acceptance evidence. Fresh setup, authenticated SQL/API/browser and native file export acceptance remain unexecuted until SQL 2019 starts.

Actual .NET API started successfully in a combined host/test process. Health 200 JSON/no-store and readiness 503 JSON/no-store observed (readiness 2.229 s with refused SQL). Documentation remains intentionally 404 unless test-local ApiDocumentation:Enabled is true; a first attempted Swagger parse on the disabled 404 failed, without indicating an application defect. Rerun with authorized test-local documentation enabled is pending. Separate execution calls have isolated loopback/process namespaces, so servers and their tests must run inside one command orchestration. Cloud browser loopback also cannot reach that host. Installed `/usr/bin/chromium` is only a launcher with its binary absent; genuine locked Playwright Chromium installation is in progress. No screenshots or full application acceptance claimed yet.

## 1 December 2026 — final acceptance execution, run 04

Native API Release rebuild now passes with zero warnings/errors. Nullable annotations were aligned with actual behavior: ScalarAsync returns Dapper's nullable result, the throwing validation helper is marked DoesNotReturn, and the already-validated cookie principal uses consistent null-flow annotation. No SQL/authentication behavior changed. DbExecutor SQL smoke adds explicit SQL NULL assertions; execution remains blocked by SQL startup. SixItems smoke's obsolete two-argument EmployeeRepository construction was updated to supply the actual existing executor/validators; it compiles. All 32 smoke projects were compiled; two initial failures (one concurrent-build file collision, one stale constructor) were retested successfully. Do not run concurrent builds/publish against the same obj/bin output.

Real Chromium headless shell 156.0.8078.79 runs after the regular Chromium executable failed its Unix socket singleton in the managed host. Actual anonymous sign-in desktop/mobile, independent custom preview/Escape/focus/empty registry, custom dropdown selection, and CSS scroll fixture passed. Five screenshots captured from real pages, explicitly separating application and component fixture evidence. The password label lookup failure was a test assumption about the existing required asterisk, not an accessibility defect; DOM evidence confirms associated labels and generated IDs. Additional local/external dropdown filtering passed. Native HTTP verifies health/readiness no-store, 118 generated OpenAPI paths and anonymous 401 restrictions. Test-local HTTP under environment Test produced an antiforgery SSL-policy failure; the existing Test/production secure-cookie policy requires HTTPS. Retesting on the README's Development HTTP configuration preserves production security.

Actual CSV/XLSX/PDF production writers executed against explicit isolated in-memory rows via the existing P14 seam; files are under `final-acceptance-20261201/writer-fixtures/`. CSV parsed with BOM/formula safety/quoting/Unicode, XLSX XML has Unicode and no formula cells, PDF has one page with extracted Hindi and decimal content. These are writer integration results, NOT canonical authenticated SQL exports, 15-grid parity, owner isolation, performance or MR070 retirement acceptance. P14: 19 checks in this configured run. No legacy export removal.

Progress workbook categories and Pending Hold retained. Four existing source-task descriptions receive dated evidence notes; task placement remains unchanged. Final full regression, per-MR and original checklist reconciliation and archive verification remain in progress.


## 1 December 2026 — final execution evidence and delivery gate

Final native source revision is recorded in final-acceptance-20261201/source-revision.json. Current results: application 342/342; library 23 passed/two unchanged Contact-only skips; API Release zero warnings/errors; 32/32 smoke project builds; 19/19 SQL-free smoke executions; actual HTTP/browser 17 checks; six genuine screenshots; configured production writer fixture 19 checks and parsed CSV/XLSX/PDF. All 145 DB files and npm manifests/locks unchanged. All confirmed compile/test defects have targeted fixes and successful retests. Five additional BS checks pass; the original auxiliary autofill script remains Blocked by its unavailable legacy host contract, without disabling its assertions. This prevents MR006 full closure.

739 detailed/current/historical crosswalk rows reconciled with original IDs and origin filenames. Original 46 authenticated notification screenshot slots are reopened as Blocked for this revision. Exact final source/archive integrity is recorded in the external checksum manifest after packaging. No production acceptance and no MR070 retirement approval is implied. SQL Server 2019 startup, fresh SQL/ADMIN/authenticated workflows, external migration/delivery, original missing ledgers and remaining resource/security/visual gates stay Blocked. Pending Hold and Code Generator remain deferred/excluded.


## Issue-resolution continuation — 1 December 2026

Verified cumulative input SHA-256: 2c432543d2cce1f4ae4aa4d7f2778d843a0aec020534784e00b4ebd07ba373e0. The workspace restarted before final packaging. Verified targeted changes were restored from the original cumulative archive and this session’s recorded changes; all final acceptance claims require the recovered logs below.

- Source fixes restored: SQL GridId aggregate metadata resolution (SQL error 130) and CSV collation normalization (SQL 4191); 49 explicit non-auth autocomplete attributes in 24 existing files; original Contact snapshot and current source contracts; current fresh-only .NET harness bootstrap and trigger-compatible pending-account fixture. No architecture, package version, Code Generator or permission module change.
- Recovery rerun: locked npm ci succeeds; BS library 25 pass/0 skip; all 8 non-auth forms and 73 relevant native fields pass the autofill audit.
- Current native SQL, full regression and browser evidence will be retained in issue-resolution-20261201. Earlier acceptance matrix remains historical until replaced with a dated reconciled matrix. No production acceptance granted.


## Final continuation evidence — 1 December 2026

All 32 .NET smoke projects build/run; application 342/342; BS25/25 with zero skips; six actual browser/API suites pass. Fresh SQL, repeat-bootstrap denial and non-DDL app identity verified. Native 15-grid default/explicit-column CSV parity and all three formats pass. Two-context strict full lock and unlock pass. No legacy production chain removed; MR070 external migration gate remains blocked. The current matrix distinguishes 53 unexecuted complete scenarios from actual external blockers. No blanket production acceptance granted.

## 1 December 2026 — cumulative continuation in a fresh workspace

Input: `SmartOffice_Updated_20261201_Cumulative.zip`, SHA-256 `7fb189d3b5e15ea99789149da15d8a0fee34242794cacbd61fecdbd8267f383d`; 2,565 archive entries, CRC clean. Original acceptance results above remain historical evidence. Current evidence is under `continuation-20261201/`.

Locked npm restore, 342 application tests, 25 BS tests, module/control audits, full client typecheck, BS build, React production build and autofill pass. API Release builds with zero warnings/errors; smoke builds and independent runs are recorded individually. SQL Server 2019 Developer 15.0.4510.2 now runs with the isolated Ubuntu ABI loader, new compatibility-150 database, canonical setup, unique private IdentityV3 ADMIN, repeat-bootstrap refusal 51956, optional disposable demo and an application SQL principal without DDL rights. Native 17-check HTTP/browser suite passes. Expanded live procedures remain in progress; no full MR closure or production acceptance is implied by these partial results. Pending Hold and external retirement/delivery gates are preserved.

### Continuation — expanded runtime and source fixes

New 57-case live API suite passes: all 12 DropdownOptions sources list/search/resolve, every canonical GridId query/page/distinct, all 11 preference values/type/no-op/reset rules, actual preview contract, scoped toolbar reads and account/owner/CSRF denial. All 32 original .NET smoke projects execute successfully (19 independent and 13 SQL-backed); the API plus 32 smokes build. The extended Employee API/browser workflow now passes, including Unicode save, real popup search/selection, cascades, stale responses, choice management and ten module lists. Documents/Notes API/browser now passes with read-only fixture access, upload/download/replacement, row-version conflicts, preserved drafts and navigation guards.

Two confirmed product defects and their retests are retained in the continuation logs: streamed CSV used optional fractional-second digits, so `.450Z` differed from legacy SQL's `.450Z` representation as `.45Z`; ExportText now preserves SQL style-126 milliseconds, and four P14 regressions plus actual Document/Note and 15-grid CSV parity pass. Readiness exceeded its budget during an actual SQL outage; the probe now uses a non-pooled connection, three-second connect timeout and zero connect retries within its existing four-second linked deadline. Cookie and anonymous readiness each returned 503 in approximately 2.5 seconds on retest. Complete recovery and metadata/viewport retests remain in progress. No external delivery, retirement, performance or full-production gate has been accepted.

### Continuation — load findings and retest gate

Actual CSV at 0/1/50,000 rows, 50,001-row refusal and 50,000-row XLSX completed. The first single-table 50,000-row PDF exceeded the 240-second outer test deadline and exhausted substantial host memory; this is a confirmed unresolved performance defect until a native retest passes. PDF generation now splits its escaped HTML into tables of at most 250 rows while preserving headers, row order, cancellation, export limits and the existing renderer. Native staged 9,999/50,000-row retests are queued; no performance acceptance is inferred from compilation. The passing diagnostics retest covers real SQL stop/start, anonymous/cookie readiness <=6 seconds, report UTF-8/dedup/client cap and server CSRF/413/429, same-session foreground confirmation, preserved unsaved draft and zero replayed business writes. All 90 en/hi module/viewport combinations passed; a warm Phone preview Escape/focus timing assertion is being retested after synchronizing with the actual focus manager. Original full MR scenarios and external prerequisites remain preserved.

### Continuation — final executable scope results

The PDF chunking native retest passes: 9,999 rows in 3.341 s; 50,000 rows in 19.153 s, 41,727,210 actual PDF bytes. XLSX has 50,001 parsed worksheet rows including its header, valid ZIP CRC and zero formula cells. Extracted PDF text contains first/last approved records and excludes record 50,001. CSV 50,000 rows passed in 334 ms; XLSX in 450 ms; overflow returned 422 EXPORT_ROW_LIMIT. Forty sequential 50,001-record grid reads observed p50 70.52 ms/p95 172.36 ms. These are one managed local workload, not production SLAs. Fixture rows were deleted with zero matching rows remaining. New live role test now passes after explicitly requesting the hidden RoleId column; no authorization product change was required. All 58 expanded API cases and all 92 actual module viewport/preview cases now pass. Final client regression is 342 application/25 BS tests, zero failures/skips, native builds and audits pass. Full original detail procedures remain separately scoped; passing subsets do not close their entire parent MR requirement.

### Final continuation outcome — 1 December 2026

Current authoritative matrix: `continuation-20261201/Master_Runtime_Acceptance_Matrix.csv`. MR013, MR016 and MR064 close within their complete stated scopes, making **15 Passed / 50 Pending / 10 Blocked**. The remaining procedures are retained verbatim and still require their unexecuted portions; they are not all environment-blocked. Final regression:342 application/25 BS tests, no failures/skips; all32 smoke projects build/run;58 live API cases;92 locale/viewport/preview cases;3 diagnostic groups; actual auth/Employee/Documents/Notes/prefs/strict-lock and50k export boundaries. All145 DB files, four npm manifests/locks and all client production files are byte-identical to input.

Additional SelectedPending execution completed69 API checks for reset/lockout/file versions/restore/profile/batch/session before reaching its legacy navigation branch. SixItems API completed23 checks. Enabled navigation chrome's7 browser checks pass after waiting for the current BS dialog/focus contract. Full open-record navigation/Close All UI remains design-blocked by the explicit FEATURE-DISABLED marker in AppWorkspace; its original assertions and failures are retained. It was not silently enabled or recast as a passing full suite. The final reference validator reuses its still-valid fixture and passes27 checks; its repeat fixture seed correctly refused duplicate test codes and that setup failure is retained.

Three confirmed runtime product defects were fixed and natively retested: timestamp CSV byte parity; readiness deadline under actual SQL outage; and50k PDF pagination. Detailed current reports, scoped checklist updates, original739-row crosswalk, source/file inventories and packaging verification are carried forward. No production release, external delivery, consumer migration, full remaining matrix closure or permission-module implementation is asserted.

### Database standardization revision — 1 December 2026

DB01–DB17 are tracked in `../architecture/database-standardization/Implementation.md`. Source contract tests (153), module structure and BS consumer audit passed. Combined SQL regenerated with 15 USP_ procedures and 141 classified canonical SQL files. Prior MR matrix remains historical evidence; SQL/API runtime checks affected by procedure renaming must be rerun. Fresh Base composition, SQL Server execution, external generator integration and full SQL formatting review remain open. No new runtime acceptance claimed.

### Configurable browser autocomplete — 1 December 2026

AC-01–AC-13 source implementation and verification are tracked in `autocomplete-20261201/Implementation_and_Verification.md`. Existing default remains off; explicit BS prop, schema and scoped provider are supported. Internal temporary inputs retain independent off policy, and authentication hints are unchanged. Policy audit passed (10 resolution, 5 provider hook-double, 14 schema assertions); 337 Node entries passed and 8 suites blocked at dependency startup. Module, BS and SQL manifest audits passed. Full typecheck/build and actual React/browser autofill remain open because locked npm restoration failed. The reusable checklist now contains 199 rows, including five new control checks. Reopen affected MR006 control and related form/selection/browser gates for current-revision runtime acceptance; preserve historical evidence and all earlier unresolved gates. No new permission work, SQL changes, or production certification.


## 2026-12-01 — BS keyboard interaction candidate (KB-01–KB-20)

All 20 checklist items re-reviewed. Source candidate only. 345 passed, 8 dependency-blocked suite starts; new keyboard contract tests 8/8 included. Module 15+2, BS 572 files/0 violations, SQL 141 manifest passed. Actual React keyboard interaction runner and semantic typecheck/build not accepted due to unavailable locked dependencies. Earlier acceptance gates and permission Pending Hold remain unchanged. See [implementation report](bs-keyboard-20261201/SmartOffice_BS_Keyboard_Implementation_and_Verification.md), [task register](bs-keyboard-20261201/SmartOffice_BS_Keyboard_Task_Register.csv), and [221-check reusable verification template](bs-keyboard-20261201/SmartOffice_Master_Verification_Checklist.xlsx).


## 2026-12-01 — UI-14–UI-16 final correction
BS-10 restores Lookup magnifier, retains Manage List; NAV-R12/FS-15 lock non-List panel inset 10px 0; FS-14 locks Employee internal field sequence and original Numeric Values section position. 363 automated passes, 8 dependency-start blocked; 424 static CSS geometry checks pass; actual React acceptance and build remain open. See [implementation and verification](ui16-20261201/Implementation_and_Verification.md). Existing runtime gates are not closed by these checks.


## UI-17 Toast checkpoint — 2026-12-01
389 automated entries passed; eight dependency-blocked suites. See `toast-ui17-20261201/SmartOffice_UI17_Toast_Acceptance_Register.csv` (34 open/source-verified or blocked scenarios) and implementation report. Source work substantially delivered but specialized source classification and full runtime acceptance remain open. No historical pass promoted.

## UI-18 full-width horizontal alignment — 2026-12-01
Employee Name, Description and Preferred Contact Methods now use shared single-column label geometry while spanning both columns. FS-16 and checklist item 50 updated. Before/after Chromium static fixtures: 1302/1680 baseline (378 alignment failures), 1680/1680 corrected; 392 Node passes, 8 dependency-blocked suite starts; module 15+2, BS consumer 573/0, SQL manifest 141 passed. Reopen affected form/control layout runtime gates; semantic typecheck, full build and live Employee/all applicable forms verification remain pending. UI-17 Toast specialized source paths and acceptance remain open. See `ui18-20261201/Implementation_and_Verification.md`.


## UI-19 toolbar icon semantics — 2026-12-01
Standard action catalog updated for Filter/FilterX, ArrowUpDown, Settings and FileDown; section/read-only icon overrides removed. 397 automated passes (5 new UI-19 tests), 8 dependency-blocked suite starts; 880 non-declaration TS/TSX syntax checks, 17 module structures, 573 BS consumer files with zero violations, 141 SQL manifest files passed. Real Lucide package export/typecheck/build and actual toolbar interaction verification remain open; prior UI-17 and other acceptance gates unchanged. See `ui19-20261201/Implementation_and_Verification.md`.

## UI-20 pagination correction — 2026-12-01

User reported a 1–100 validation error after selecting All in Employee. Source proves a common 250-row All batch conflicts with diagnostic GridIds 1021/1022 (100-row cap); Employee GridId 1010 normally permits 250 in this baseline. The exact reported Employee runtime error remains unconfirmed. Shared All batch resolution now uses at most 100, or a smaller configured positive option maximum. GT-15 and the BS rules record the invariant. Five new contract tests and all three project audits pass; regression: 402 passed, eight dependency-start failures. Existing reusable Excel case 138 (Pagination) remains Not run pending actual runtime. Reopen affected grid gates and retain all prior pending/blocked items. See `ui20-pagination-20261201/Implementation_and_Verification.md` for detailed checks; no runtime or production closure claimed.

## UI-21 notification navigation and publishing — 2026-12-01

Confirmed cross-workspace Bell navigation defect corrected with explicit workspace in shared `openPage` (NAV-R13). Project ADMIN publishing enabled; existing server role/account checks and missing-key default disabled retained; delegation remains disabled with empty allowlist. Five UI-21 tests pass in isolation; expanded regression run 416 passed, eight dependency-blocked suite starts. Module 15+2, BS 573/0, SQL manifest 141 pass. Reopen MR019/MR020/MR025/MR074 and N21-06–11 for real browser/URL/SQL/SignalR, critical lock, authorized publishing, and semantic builds. Existing Excel MR019/MR020/MR025/MR074 remain Not run; no runtime result promoted. See `ui21-notification-20261201/Implementation_and_Verification.md`.


## AR-01 — Application-wide repository consolidation — 2026-12-01

30 primary repository contracts plus two retained internal/session and streaming boundaries; 47 former contract names retired, 147 current signatures, 153 baseline method-body hashes verified. Five new AR-01 contract tests and total 421 Node passes; eight dependency-start failures (esbuild); module 15+2, BS 573/0, SQL manifest 141 pass. Native .NET/compiled DI and smoke blocked (SDK absent), full client builds/typecheck blocked (dependencies missing), fresh SQL and authenticated runtime not run, external generator integration blocked (source absent). Reopen affected MR gates; preserve all historical unresolved items. The single-sheet, five-column reusable workbook has 227 tasks with statuses reset to Not run. See `ar01-repository-20261201/Implementation_and_Verification.md` and `Current_Interface_Inventory.md`. No production certification.

## AC-01 — Numeric App Choice group references — 2026-12-02
AC01-01–05: numeric metadata/FK and stable seed; API/repository contracts; Employee/Documents and wrong-group selection; choice manager, cache and group deletion; generator/native builds/runtime. Source checks passed: four new AC-01 contract tests; final Node run 397 passed, 8 dependency-start blocked; 15+2 module audit, BS 574/0, 141 SQL manifest files and Combined SQL regeneration passed. Native .NET, full TS semantic build, fresh SQL execution and authenticated browser/API checks not accepted. External generator absent. Reopen all affected dropdown and metadata gates. Preserve earlier unresolved items. See `ac01-20261202/Implementation_and_Verification.md` and reusable 232-row checklist.

## 2 December 2026 — LG-01 logging accuracy and structured context

Source changes integrated in latest LG-01 candidate. Refer to `lg01-20261202/LG01_IMPLEMENTATION_REPORT.md`, `LG01_Acceptance_Cases.csv`, current Master Verification workbook and retained logs. Final Node selection 403 passed / 8 missing-esbuild startup blockers; module, BS and SQL manifest audits pass. Native .NET, SQL Server and authenticated runtime unavailable; full frontend typecheck/build blocked by dependencies. Reopen affected MR015, MR072, MR075, related module detail/diagnostics and build gates; do not carry historical passes forward as LG-01 runtime acceptance. All 60 LG-T cases are open for native/runtime acceptance. Reusable workbook 292 rows, one sheet, five columns, statuses Not run. No changes to SQL, config, dependency locks, permissions, notifications or deferred GR-01. Production acceptance remains open.

## NT-01 — Notification Bell A.2 compact presentation (2026-12-02)

Approved source implementation on AC-01 full cumulative handoff. Seven production frontend files changed, including opt-in BS ActionMenu keyboard/outer Escape coordination. Existing delivery/provider, server, SQL, AppSettings, access, Toast and strict lock untouched. Nine scoped geometry tokens; 355px desktop, 206.5px one-notice CSS fixture with 24px interactive targets (above illustrative height), 10 CSS fixture cases passed. Five new contract tests; final expanded regression 425 passed and eight esbuild-dependent suite starts blocked. Three changed TSX transpiles passed (syntax only); module 15+2, BS 574/0, SQL 141 passed. Locked restore failed DNS EAI_AGAIN; semantic typecheck, app/library builds and real mounted smoke blocked. All NT-T01–NT-T12 re-audited, runtime status partial/pending/blocked; no source/fixture pass promoted to production acceptance. 244-task reusable five-column single-sheet workbook includes original 232 rows unchanged. Reopen/retain MR019/MR020/MR025/MR074 for authenticated cross-workspace/read/live/lock/access/keyboard cases; other unresolved gates remain. See `nt01-notification-popup-20261202/Implementation_and_Verification.md` and evidence. GR-01, configuration cleanup, Permission remain deferred.

## 2 December 2026 — LG-01 + NT-01 merged candidate

Current authoritative source combines both branch changes; 407 Node tests passed / 8 missing-esbuild startup blockers; 10 targeted contract checks and 10 Chromium CSS fixture scenarios passed. Architecture audits passed. 304-row reusable workbook (292 Not run, 7 Partial, 4 Pending, 1 Blocked); no new runtime acceptance claimed. See `lg01-nt01-merge-20261202/MERGE_REPORT.md` and checklist. Native SDK/SQL, locked dependencies, semantic builds and authenticated mounted runtime remain open. All earlier unresolved items retained.

## GT-16 — 2026-12-02
Source implementation completed; 411 Node passes, eight missing-esbuild suite startup blockers; 18/18 targeted, three architecture validators passed. Fresh SQL, actual host/browser and semantic builds remain open. Reopen MR015/MR025/MR075 and applicable grid/build gates. See `gt16-grid-record-links-20261202/GT16_IMPLEMENTATION_REPORT.md` and 310-case workbook; six new cases Not run.


## UI-22 (2026-12-03) — reopened visual/build checks
| ID | Status | Verification / closure |
|---|---|---|
| UI22-01–03 | Partial | Shared default, list consumers and negative audit probe pass at source; mount List grids, measure real viewport/last column with preferences, pin/reorder/hide/resize. |
| UI22-04/07 | Partial | Shared sr-only and emptyText source checks pass; verify one visible prerequisite and accessible status, including Profile Versions and Group Choices, and Global Search. |
| UI22-05/06 | Partial | Geography shared compact label calculation and source inventory complete; compare actual horizontal/vertical, narrow/desktop, saved preferences, cascade and neighboring sections. |
| UI22-08 | Partial | 49/49 focused, 460 successful broader, 8 esbuild-dependent suite loads blocked, 3 audits pass. Full semantic typecheck/build and browser remain open. Preserve unrelated prior statuses. |


## DT-01 — Label standardization, 3 December 2026
- DT01-V01 — Source labels and shared helper contracts: Passed (6/6 DT-01; 466 combined source/helper checks).
- DT01-V02 — Protected source and audits: Passed within scope; 598 Server/Database files unchanged; existing BS formatter implementation unchanged.
- [ ] DT01-V03 — Restore locked npm, semantic typecheck/build and eight dependency-blocked suites: Blocked (ENOTCACHED, registry lookup failed, missing esbuild).
- [ ] DT01-V04 — Mounted User Create/Detail/Security, Employee, all applicable GridId labels/chooser, account preference and EN/HI checks: Not run.
- [ ] DT01-V05 — Actual localized/raw export headings: Not run.
- [ ] DT01-V06 — SQL metadata synchronization, Employee text temporal columns, raw Notification Management conversion: Approval required, no changes. Keep intentional raw Log UTC field.
See `dt01-20261203/DT01_Implementation_Report.md` and actual evidence; previous statuses and held items preserved.


### GR-02 — Grid configuration and layout runtime gate (2026-12-03)
GR02-01–GR02-15: source implementation/audit recorded in `gr02-20261203/GR02_Activity_Register.csv`; 12 targeted and 479 combined successful checks, eight dependency-blocked suite loads, full build blocked. Browser interaction, request counts, preferences across account/reopen, export, authorization and all List/Section/Lookup surfaces remain OPEN. See continuation and actual execution logs. Historical Master workbook statuses remain unchanged.


## UI-22R — Reopened visual defects (3 December 2026)
- UI22-04/07 REOPENED by user: structural correction source and isolated Chromium fixture pass (single visible prerequisite, named status). Actual Employee/Group mounted UI and screen-reader speech still open.
- UI22-05/06 REOPENED by user: actual lookup wrapper selector corrected; before/after isolated measured geometry passed, 12 scenarios. Actual horizontal/vertical/narrow/desktop, EN/HI, popup and cascade acceptance open.
- UI22R regression: 479 successful source/helper checks, 8 dependency-blocked suite loads; full build blocked. Do not promote historical acceptance statuses. See `ui22r-20261203/UI22R_Implementation_Report.md`.


## GR-03 gates

| Gate | Status | Evidence / closure |
|---|---|---|
| GR03-SOURCE | Passed (source only) | 14 new tests, 492 combined successful checks, three audits, syntax pass. |
| GR03-FIXTURE | Passed (isolated Chromium) | Four synthetic 2,000-record cases, restore 1550 with both offsets. |
| GR03-BUILD | Blocked | Locked npm dependencies unavailable; full semantic build open. |
| GR03-MOUNTED | Pending | Actual List/Detail, viewport, cache/network, selection, section and lookup tests. |
| GR03-SECURITY | Partial | Scope and abort contracts pass; live account/owner/diagnostic access acceptance open. |

Existing 360-case Master workbook and prior statuses retained; new 20-case activity register is separate.
