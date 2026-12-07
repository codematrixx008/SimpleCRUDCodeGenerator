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

# SmartOffice — NT-01 compact notification popup candidate (2026-12-02)

**Historical NT-01 branch: cumulative from AC-01.** Approved A.2 Bell presentation implemented: scoped 355px layout, existing BS controls and theme, compact rows, horizontal footer, More menu with opt-in keyboard handling. Server, database, notification delivery, critical lock and Toast remain unchanged. See `AGENTS.md` NT-R01–NT-R10 and `docs/verification/nt01-notification-popup-20261202/Implementation_and_Verification.md` in the cumulative package. Source/contract checks and Chromium CSS geometry fixtures passed within their scope; locked dependency restore, semantic builds and authenticated mounted acceptance remain open. GR-01 and React environment cleanup remain deferred. Fresh SQL only; no migrations/PowerShell; Permission Pending Hold. Historical headings below are preserved, not current status.

---

# SmartOffice — AR-01 repository architecture candidate (2026-12-01)

**Current baseline: AR-01, cumulative from UI-21.** Follow `APPLICATION_REPOSITORY_RULES.md` for one primary repository interface per implementation, operation-group comments and single-line ordinary DI. The previous two-port standard is superseded. Thirty primary contracts and two documented narrow boundaries; native .NET build, compiled DI/smoke and actual SQL/API/runtime acceptance remain open. See `docs/verification/ar01-repository-20261201/Implementation_and_Verification.md` and the living register in the cumulative archive. Historical readiness headings below are not current acceptance. No SQL or client production changes; fresh SQL only; permissions Pending Hold.

---

# Navigation Phase 4 — 1 December 2026

Source corrections and final executable re-audit complete; full React/authenticated acceptance remains open. Global Search now opens an eligible Detail for exactly one explicit matching record, superseding the previous list-only policy. Both tab strips have independent overflow controls. Follow [mandatory navigation rules](APPLICATION_NAVIGATION_RULES.md) and [Phase 4 evidence](docs/verification/navigation-phase4-20261201/Implementation_and_Verification.md) in the cumulative package. Clean source includes the mandatory rules but omits historical evidence. See the living register for native runtime gates.

---

# Database standardization candidate — 1 December 2026

See [implementation and remaining gates](docs/architecture/database-standardization/Implementation.md). All 15 application SPs renamed to USP_; manifest and Base hash validation added. Previous runtime results below are historical for this revision. Fresh SQL/API and Base-only composition remain unverified.

# SmartOffice — current acceptance continuation, 1 December 2026

Three verified runtime fixes: canonical CSV timestamp precision, readiness within its outage budget, and 50,000-row PDF pagination (19.153 s in the isolated local workload). Final checks include 342 application tests, 25 BS tests, all 32 .NET smokes, 58 expanded live API cases, 90 locale/viewport module cases and two live preview cases. Current master status: **15 Passed / 50 Pending / 10 Blocked**. This is an updated cumulative candidate; production acceptance remains open.

Start with [current readiness](docs/verification/continuation-20261201/Production_Readiness_Report.md), [test results](docs/verification/continuation-20261201/Automated_Test_Results.md), [run guide](docs/verification/continuation-20261201/Run_Guide.md), and the [living register](docs/verification/Master_Runtime_Verification_Register.md). Fresh SQL Server 2019 compatibility 150 only; SQL-only bootstrap; no migrations/PowerShell. Granular permissions remain deferred. Open-record navigation UX remains explicitly disabled in the current source; enabling it is not part of this acceptance continuation. External SMTP/push/consumer migration and unexecuted complete procedures remain open. Historical statements below are superseded where they differ.

---

> Updated cumulative verification — 1 December 2026: native builds,342 application tests,25 BS tests,32 .NET smoke projects and six actual runtime suites pass against isolated SQL Server 2019 compatibility level 150. Production acceptance remains open (12 MR Passed/10 Blocked/53 Pending). See [current readiness](docs/verification/issue-resolution-20261201/Production_Readiness_Report.md) and [setup/run guide](docs/verification/issue-resolution-20261201/Environment_Setup_and_Run_Guide.md). Historical headings below are preserved.

# Current cumulative acceptance candidate — 1 December 2026

**Production acceptance: Blocked.** This cumulative project starts from the exact `SmartOffice_Diagnostics_20261201_SourceCandidate.zip` (2,215 files, SHA-256 `90d490c7dd28c7edb69ce037cc53a4f15d78d1b6f0391ce8aa4d07a73b321375`). Native source/build defects are fixed; locked packages, full TS, BS/React/API builds, 342 application tests and 19 SQL-free .NET smoke projects pass. All 32 smoke projects compile. Actual anonymous HTTP/browser checks and writer fixtures pass within their recorded scope. SQL Server 2019 cannot start in this managed host, so fresh SQL/ADMIN/authenticated acceptance and MR070 export retirement remain Blocked. Six real anonymous/component fixture screenshots do not substitute for the original authenticated workflow matrix.

Use [current production-readiness report](docs/verification/final-acceptance-20261201/Production_Readiness_Report.md), [actual results](docs/verification/final-acceptance-20261201/Automated_Test_Results.md), [setup/run guide](docs/verification/final-acceptance-20261201/Environment_Setup_and_Run_Guide.md) and the [permanent MR001–MR075 register](docs/verification/Master_Runtime_Verification_Register.md). Fresh database only, SQL Server 2019 compatibility 150, SQL-only administrator bootstrap, no migrations/PowerShell. Original historical headings below are retained as history, not current acceptance.

---

# Current cumulative source candidate — Toolbar (2026-11-30)

Toolbar uses developer registration plus sparse DB visibility overrides, not independent source modes. Read [developer guide](docs/toolbar/Developer_Guide.md), [verification report](docs/toolbar/Verification_Report.md) and [living master register](docs/verification/Master_Runtime_Verification_Register.md). Use matching fresh database SQL only. Native acceptance remains pending; historical runtime evidence does not certify this revision.

---

# Current cumulative source candidate — DropdownOptions (2026-11-30)

Read `docs/dropdown-options/Final_Cleanup_Report.md` and `docs/dropdown-options/Final_Cleanup_Checklist.csv` before deployment. Central DropdownOptions is the permanent default, with no enable switch or old API alias. All seven redundant legacy backend chains have been removed in source; external client transition and native acceptance remain pending. Fresh database only, use matching Combined_Setup.sql. This is not production accepted.

**Living master verification register:** [Master Runtime Verification & Pending Source Cleanup](docs/verification/Master_Runtime_Verification_Register.md). Update this same register after each implementation milestone and test run; carry it forward in every cumulative ZIP. See `AGENTS.md` for the mandatory maintenance rule.

---

# Current source candidate — Grids Option B++ (30 November 2026)

This revision implements the hybrid Grid registration, single SQL entry point, and opt-in structural metadata cache. **Runtime acceptance is pending.** Read [the Grid verification report](docs/grids/Grids_Verification_Report.md) and [developer guide](docs/grids/Grids_Developer_Guide.md) before setup or deployment. Use a **new empty database** and the current Combined_Setup.sql; never run it over an existing database. Historical runtime evidence below does not certify this revision. The optional cache is disabled until deployment/version and performance testing is complete.

# Fresh database setup revision — 30 November 2026

Use [database/Utilities/00_README.md](database/Utilities/00_README.md) for the current mandatory and optional execution sequence. This revision removes the redundant fresh-seed employee account backfill, updates seed dependency messages and separates optional demo scripts. SQL execution of this revision is pending; earlier reports describe historical runs.

# Current recovered UI delivery — 29 November 2026

Read [current verification report](docs/Recovered_Delivery_Verification_20261129.md) before using historical verification claims. The source is updated and build/contract checked; runtime acceptance has explicitly Failed/Blocked items.

# BTS Office Employee — oc10 final fresh Work verification

Verified on 29 November 2026 against a new isolated SQL Server 2022 Developer instance, compatibility level 150. Read `docs/Final_Runtime_Verification_Report.md` for feature statuses, evidence and remaining limits. This is a runtime-tested source candidate; production approval is not implied.

## Fresh database setup — SQL only

1. Create a new empty SQL Server 2019+ database and set compatibility level 150. Never run Combined Setup over an existing database or drop a database to repeat setup.
2. Select that database and execute `database/Utilities/Combined_Setup.sql` in SSMS SQLCMD mode, or use `sqlcmd -b -d <fresh_database> -i <file>`.
3. Execute `database/Utilities/Initialize_Administrator.sql`, then `Verify_Fresh_Administrator.sql` before creating Employees. The initializer creates one standalone activated ADMIN, with its reserved role, and refuses populated installations. It now declares all SET options required by filtered indexes.
4. The initializer contains the original handoff's disposable test password hash. Use the separately supplied original handoff credential only for isolated testing. For a real deployment replace it with a unique compatible ASP.NET Identity V3 hash. Plaintext test credentials are omitted from this source ZIP.
5. Set `ConnectionStrings__DefaultConnection` securely in the local process environment or .NET User Secrets. No runtime database credentials are committed.

Do not run demo installers for a real company. For an isolated development database only, follow the separate OptionalDemo sequence after administrator verification. Do not run archived SQL or historical upgrade instructions for this fresh workflow. Historical documents and legacy test harnesses may describe previous releases. The final report and this fresh sequence take precedence.

## Restore, build and run

Requires Node/npm, .NET 8 SDK and access to the new SQL Server database.

```sh
npm --prefix client ci
npm --prefix client run typecheck
npm --prefix client run build
dotnet restore server/ptsOffice.Api/ptsOffice.Api.csproj
dotnet build server/ptsOffice.Api/ptsOffice.Api.csproj
npm --prefix client run dev -- --host 127.0.0.1
```

In a separate terminal start the API with `dotnet run --project server/ptsOffice.Api`. Its development profile uses HTTP 5089. The client uses 5173 and proxies `/api` to 127.0.0.1:5089. Check `/api/health` and `/api/ready`. Loopback binding also avoids Vite interface enumeration restrictions in isolated Work environments.

Configure `Email:Profiles:General` and `ActivationEmail:PublicAppUrl` using secure local configuration. Development pickup-directory delivery was verified, including actual Employee creation, account activation and login. External SMTP delivery remains unverified. No activation tokens, passwords, mail files or database dumps are included.

At that historical acceptance run, notification publishing and delegation were disabled in committed production defaults. That run enabled them only in process-local test configuration, with a deliberately assigned sender role and team-only sending. UI-21 supersedes the former project ADMIN publishing default; see the current configuration below. Actual browser/OS alerts remain blocked by the headless browser's denied notification permission, even with isolated test VAPID configuration. Queued or stub-provider delivery is not treated as an actual desktop alert.

## Database source and rebuild

`database/Utilities/BuildSequence.json` declares the existing folder and deferred-foreign-key order. Rebuild with:

```sh
node scripts/rebuild-combined.mjs
```

Windows users can run `database/Utilities/BuildCombinedSql.bat`, which invokes the same Node builder without PowerShell. No database connection is made by the builder. It writes Combined_Setup.sql atomically, preserves canonical object definitions, and skips absent/empty optional Types and Sequences folders. The previous revision was executed on another new empty database; the 30 November revision has been regenerated and statically checked but has not been executed against SQL Server.

## Verification commands

```sh
node scripts/check-module-structure.mjs
npm --prefix client run check:react-server-contracts
dotnet run --project server/tests/EmailService.Smoke
dotnet run --project server/tests/Architecture.Foundation.Smoke
dotnet run --project server/tests/Architecture.RepositoryContracts.Smoke
```

The React/server-contract npm command runs the existing TypeScript transport contract suite; compiled .NET interface checks are separate. The report lists all 65 handoff contract tests and SQL smoke commands. SQL smoke projects require explicit disposable-database configuration; do not point them at a company database. UserRoleLinking.Smoke now creates a fresh fixture database from current canonical SQL without migrations or demo installers. Some older, unselected harnesses still reference historical schemas; do not use them as fresh acceptance entry points.

## Delivered evidence

The separate screenshot ZIP contains 66 real annotated browser captures with raw originals and manifests. It covers all 16 notification tabs and 44 of the 46 required screenshot slots. Slots 33 and 44, requiring real reminder/OS alerts, are Blocked; 33a is a real diagnostic screen, not a substitute alert. See the complete report for source Done, runtime Passed, Failed-attempt and Blocked statuses.

## Repository simplification (2026-11-29)

40 flat module contracts migrated. See [implementation and verification reports](docs/RepositorySimplification/05_ImplementationProgress.md). Compiled/runtime acceptance is pending.

### Independent Users and Authentication (2026-11-30)

See [implementation plan and verification report](docs/auth/SmartOffice_Independent_Users_Auth_Implementation.md). Use the fresh database setup only.

### Reusable related records and relationship reference

- [Implementation plan](docs/architecture/SmartOffice_ReusableCore_Relationship_ImplementationPlan.md)
- [Implementation report and release gates](docs/architecture/SmartOffice_ReusableCore_Relationship_ImplementationReport.md)
- [Direct Employee–Phone reference](docs/architecture/Direct_ParentChild_Reference.md)
- [Reusable module integration and isolated test fixture](docs/architecture/Reusable_Module_Generator_Integration.md)

This source revision requires a new empty database; use the existing Utilities sequence. Do not apply to an existing database. Live .NET/SQL/browser acceptance is not certified by static checks.

### Notification independence — 30 November 2026

Common notification persistence and recipient operations use generic related-record snapshots and Users/Roles. HRMS audience SQL and manager-assignment integration are under `Modules/Employees`; the application composition registers that extension when `Notifications:HrmsAudienceEnabled` is true. A future base-only composition uses `new NotificationAudienceRules()` and registers only its own routes under `Notifications:ModuleRoutes`. The HRMS retains its existing route aliases and feature flags. New HTTP module locks require an explicit registered scope; CLI compatibility can use the configured `LegacyModuleScope`. `Notifications:ApplicationTitle` controls the push label without exposing notification content. Run the fresh database setup only. Source evidence and blocked acceptance items are in `docs/architecture/Notification_Independence_ImplementationReport.md`. The test-only `server/tests/NotificationIndependence.SqlSmoke` installs a canonical subset in a separate EMPTY disposable database, not the production DB.


### DropdownOptions revised V2 source closure (2026-11-30)

Existing AppChoices management and independent Lookup Search preserved; explicit entity Three-line management integrated; obsolete standard adapters, duplicate dispatch and rollout flags retired. Read the [implementation and verification report](docs/dropdown-options/Final_Source_Closure_V2_Report.md), [reconciled revised checklist](docs/dropdown-options/Revised_Final_Source_Closure_Checklist_V2_Verified.csv), [original checklist reconciliation](docs/dropdown-options/Original_121_Reconciliation_V2.csv) and [living runtime register](docs/verification/Master_Runtime_Verification_Register.md). Source candidate only; native build/SQL/browser and external migration remain open. Continue to update the same register during later modules.


### Grid exports

See `docs/exports/Developer_Guide.md` and `docs/exports/Verification_Report.md`. Canonical CSV/XLSX/PDF supports 15 explicitly approved grids including five owner sections. Legacy JSON CSV and related exports remain until native parity and migration are verified (MR070). Fresh SQL only.


### Diagnostics — 1 December 2026

Existing infrastructure refined; see [Developer / Operator Guide](docs/diagnostics/Developer_Operator_Guide.md), [Verification Report](docs/diagnostics/Verification_Report.md), [52-row checklist](docs/diagnostics/Verified_Checklist.csv) and the living [Master Runtime Verification Register](docs/verification/Master_Runtime_Verification_Register.md), MR072–075. Native acceptance and earlier open gates remain pending.

## Forms and sections development contract

Read [APPLICATION_FORM_SECTION_RULES.md](APPLICATION_FORM_SECTION_RULES.md) alongside AGENTS.md and the BS/navigation rules. Phase 5 preserves existing `keepMounted` and the page-owned draft architecture. Full authenticated runtime acceptance is tracked separately in the living register.

## Phase 6 — Data Grid and Toolbar

Read [APPLICATION_GRID_TOOLBAR_RULES.md](APPLICATION_GRID_TOOLBAR_RULES.md) before changing grid or toolbar behavior. The shared grid has a 27px header and 0px 9px footer padding, a measured scrollable column menu, and a single Lucide icon for one or multiple custom search forms. GT-14 defines standard Lucide action icons, distinct filter summary/clear and format-specific exports. Native acceptance remains tracked in the living register.

### Browser autocomplete configuration

For applicable BS controls, pass `autoComplete="email"`, `autoComplete="on"`, `autoComplete="off"` or another standard HTML hint. `SchemaFormDef.AutoComplete` and `BsControlProvider.defaults.autoComplete` provide schema and scoped defaults. An explicit control prop wins; the default remains `off`. Browser suggestions are not application dropdown/lookup suggestions. See BS-08 in `client/packages/my-bs-controls/BS_CONTROL_RULES.md` for implementation and regression rules. No new Settings UI or persistent database setting is introduced.

### BS keyboard policy
Use the existing `BsControlProvider` defaults, optional `SchemaFormDef.Keyboard`, and applicable explicit control props for keyboard configuration. See BS-09 in [BS_CONTROL_RULES.md](client/packages/my-bs-controls/BS_CONTROL_RULES.md) for the complete contract and test commands. A redundant clear/arrow is not an additional Tab stop; Alt+Delete is an explicit selection-clear shortcut for applicable compound controls. Enter-as-Tab is opt-in. See the cumulative keyboard verification report for outstanding runtime gates.

### UI regression verification (UI-01–UI-13)

Before modifying application shell, page tabs, shared control geometry, trailing actions, focus styling or popup placement, read NAV-R08/NAV-R11, FS-10/FS-13, BS-10/BS-11 and GT-11/GT-13 together with BS-08/BS-09. Run reusable UI regression cases U-T01–U-T22 (or their existing deduplicated equivalents) and previous verification gates. Source/static/CSS fixture evidence is not real runtime acceptance. Record new and reopened issues in `docs/verification/Master_Runtime_Verification_Register.md`; no blocked test marked Passed or Done.


### UI-14 and Employee field layout
Follow corrected BS-10 action semantics (List = Manage; Search magnifier = Lookup Browse/Search/Select) and FS-14 approved row-major Employee form arrangement. Keep existing action callbacks, optional Manage visibility and all previous rules. Do not implement deferred permission logic. Verify new and existing Employee records, responsive fallback and shared lookup consumers.


**UI-14–UI-16 locked:** Follow BS-10 for distinct Manage (List) and Lookup (Search) icons, NAV-R12/FS-15 for non-List child padding `10px 0`, and FS-14 for row-major Employee horizontal field arrangement. Numeric Values stays in the existing right-hand section position; no section relocation.

## UI-17 — Centralized operation feedback (planned)

Follow BS-12 in [BS_CONTROL_RULES.md](client/packages/my-bs-controls/BS_CONTROL_RULES.md) and the [sequential implementation plan](docs/verification/toast-ui17-20261201/Sequential_Implementation_Plan.md). This planning checkpoint changes documentation only; existing toast behavior is not yet migrated.

### UI-18 — Full-width horizontal field alignment
Follow FS-16 in [Application Form & Section Rules](APPLICATION_FORM_SECTION_RULES.md). Paired full-width rows retain their first-column label alignment. See [verification](docs/verification/ui18-20261201/Implementation_and_Verification.md). This targeted source correction does not close outstanding UI-17 Toast or authenticated runtime acceptance.

### UI-20 pagination source correction

Shared BS Grid `All` now requests bounded remote batches of at most 100, respecting smaller configured page-size options. Numbered pagination and server/SQL validation are unchanged. See GT-15 and `docs/verification/ui20-pagination-20261201/Implementation_and_Verification.md`. Actual Employee error reproduction, browser verification and builds remain open.

### UI-21 — Notification navigation and publishing source correction

Global notification popup navigation now passes the registered destination workspace through the shared `openPage` adapter (NAV-R13). Project `Notifications:Publishing:Enabled` is true so authenticated ADMIN can publish using existing server authorization. Delegated sending remains false with an empty role allowlist and direct-report-only scope. This is a project configuration change, not a new permission module or a change to missing-key fail-closed defaults in reusable server code. Deployment-specific environment settings can override appsettings. Restart the API after configuration changes. Serve the frontend and `/api` on the same public origin; forward the notification hub negotiate and WebSocket routes with the existing cookie/antiforgery policy. Actual delivery, critical lock, and browser acceptance remain pending. See `docs/verification/ui21-notification-20261201/Implementation_and_Verification.md`.

## AC-01 — App Choices numeric group identity

Current source checkpoint: AC-01. `AppColumns.ChoiceGroupId` is INT FK; API and React bindings use numeric GroupId. Read `APPLICATION_APP_CHOICE_RULES.md` and `docs/verification/ac01-20261202/Implementation_and_Verification.md`. Fresh empty SQL database and matching rebuilt API/client required. Prior acceptance gates remain open.

## Current baseline — LG-01 (2026-12-02)
LG-01 is the latest source candidate, based on AC-01. Read START_HERE.md and APPLICATION_LOGGING_RULES.md. Structured optional context, origin preservation, route/module correction, safe redaction, exception/UI details and regression sources are integrated. See the latest `docs/verification/lg01-20261202/` report and reusable workbook. Native runtime/build acceptance remains open. No unrelated feature, database or configuration changes.
