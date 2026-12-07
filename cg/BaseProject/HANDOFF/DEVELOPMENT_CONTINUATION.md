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

# UI-21B — Development continuation (visual acceptance OPEN)

Retrieve exactly `SmartOffice_UI21B_20261203_SourceImplemented_VisualAcceptanceOpen_Cumulative.zip` from ChatGPT Library; verify SHA, CRC and entry count using delivered `SmartOffice_UI21B_20261203_Integrity.json`. Parent is `SmartOffice_UI21_20261203_SourceImplemented_VisualAcceptanceOpen_Cumulative.zip` (3584 entries, SHA-256 `445a0d04f85d427573123144757a4f5399cc979ee903c8eee679e47e5823483c`). Do not apply patch to cumulative again. Read START_HERE, AGENTS, permanent application rules, UI21B Developer Guide, 95 activity register, 360-case master and evidence. A01–A06 are approved and implemented at source; do not redo prior UI-21 or DN-01 changes. Prior UI-20/DN-01/AR-02 gates remain open and Pending Hold retained.

1. Restore locked Node/npm packages (no lockfile changes). Run npm ci from client, typecheck, build:library, build, combined command in evidence/commands.txt. Complete eight esbuild-dependent suites, including updated module-session-wiring. Use .NET 8 and existing disposable SQL Server 2019 compatibility 150 setup per Combined_Setup.sql and SQL-only ADMIN bootstrap. No migrations/PowerShell/production data/real notifications. Run required native API/DI checks when available. Do not count source or JSDOM as actual browser acceptance.
2. Login ADMIN on isolated application; Employee Edit > Phone / Address Add and Edit in popup and inline: compare field positions, blank/actual readonly ID, owner label and no fake ID. Save/Cancel with expected existing payload and owner associations; check invalid input and switch owner; verify responsive, keyboard, focus, read-only and no layout overflow. New User and existing User read form: compare geometry and exact field order, blank ID/timestamps; confirm network Create payload unchanged and no write controls on Read. Verify roles, activation and sessions separately.
3. App Choice Groups New: inspect GridId 1007 metadata/default/preference columns, disabled toolbar and empty message. Only chooser-metadata, preferences and registered toolbar metadata allowed; no /grids/query, distinct, export or owner CRUD. Verify keyboard, double click, All Menu and save failure; valid Save then existing navigation and successful matching GET unlock normal grid. Failed/mismatched/aborted GET must not mount related data. Check group scope and Group Key immutability. Switch records and account, compare actual widths (metadata limitations retained).
4. App Choices with localization OFF: no section in either mode. In disposable environment enable existing localization feature, verify New shows disabled Language, Translated label, Save, Remove, no translation calls/draft mutation. Save valid Choice and load matching saved ID; verify existing PUT/DELETE and group refresh; failed Save/GET and switching accounts/records preserve isolation. Restore feature config. Do not change product defaults.
5. Documents: with DN-01 authorized ADMIN and read-only/non-owner cases, compare Create/Edit/Replace/View layout. New no preview/download; upload required and original 10 MiB/type validation. Existing metadata Save does not require file. Disabled unbound upload has no file mutation. Replace uses rowVersion; cancel discards candidate; existing file preview/download and access preserved; verify allowed PDF/PNG/JPEG, rejected invalid size/type, stale rowVersion, file cleanup. Denied owner cannot access. Capture actual screenshots, network/status and no secrets.
6. Rerun UI-21 Employee/GT-16/previous open UI-20 and DN-01 checks as applicable; preserve unrelated historical statuses. Complete 30 runtime/combined tests in tracker and remaining partial activities, verify UI-20 5px gaps/37% ratios, account override, 25px controls, light/dark, responsive and scroll. Update Master 360 rows and actual evidence; repackage new cumulative, clean, patch only after integrity checks. No production readiness claim until applicable gates pass.

Blockers in this session: npm cache ENOTCACHED, DNS/online timeout, missing React/BS/Vite/TypeScript types, esbuild, .NET/SQL tools, originating browser context. 455 executable checks passed, 8 suites blocked. No live acceptance executed.

---

# UI-21 — Create/Edit layout source checkpoint (3 December 2026)

**Authoritative continuation:** `SmartOffice_UI21_20261203_SourceImplemented_VisualAcceptanceOpen_Cumulative.zip`. Employee source changes implemented. 446 executed source/helper checks passed, eight esbuild-dependent suites blocked; three source audits passed. Native/build/visual acceptance open. Read `docs/architecture/UI21_Developer_Guide.md`, `docs/verification/ui21-20261203/` (reports, 130-case register, current master workbook and continuation). Preserve DN-01 and UI-20, previous AR-02 open gates, all Pending Hold and historical evidence. Other module findings A01–A06 require approval. Verify delivered integrity JSON. Historical checkpoints below are not current.

---

# UI-21 — Development continuation (visual acceptance OPEN)

Retrieve exactly `SmartOffice_UI21_20261203_SourceImplemented_VisualAcceptanceOpen_Cumulative.zip` from Library; compare entry count, CRC and SHA-256 to `SmartOffice_UI21_20261203_Integrity.json`. Parent is `SmartOffice_DN01_20261203_SourceImplemented_RuntimeAcceptanceOpen_Cumulative.zip` (3554 entries, SHA-256 `6d86fe1bd5de6a032b28ed6a710d1cca49f08cef2bed948e1958dfa1f37feda0`). Read START_HERE, AGENTS, permanent rules, UI21 Developer Guide, audit, 130-case register, Master 360-case workbook and actual evidence. Do not redo UI-20 or DN-01, and do not implement A01–A06 without approval.

## Exact closure instructions

1. Restore .NET 8, Node 22 and locked npm packages; no lockfile changes. Run `npm --prefix client ci`, `npm --prefix client run typecheck`, `npm --prefix client run build:library`, `npm --prefix client run build`, native API build, and `node --experimental-strip-types --test tests/*.test.cjs packages/my-bs-controls/tests/*.test.cjs packages/my-bs-controls/tests/*.test.mjs` from client with installed dependencies. Rerun three root audits. Resolve actual failures, not missing packages by inventing stubs. Eight esbuild suites remain unexecuted. Follow earlier DN-01/UI-20/AR-02 closure instructions for their open native/browser checks.
2. Create new disposable SQL Server 2019 DB compatibility 150, run Combined_Setup.sql then SQL-only Initialize/Verify Administrator, with isolated credentials; no migrations, PowerShell, production data or real notifications. Start API and React. Login ADMIN, use fresh New Employee and compare with a saved Employee at same viewport/zoom/preferences (1920x1080, 1366x768, 1280x720, 1024x768, <=760px; include paired-section 460px, XL 1200px breakpoints). Capture before and after section IDs/order, positions, widths/height, normal row rhythm and screenshots. Expand Audit and Profile versions in both modes. Verify blank/read-only ID and six audit values; Name and Description full-width alignment, existing UI-20 gaps, theme, one child scrollbar; repeat horizontal/vertical, 2–6/12 and control sizes on disposable user preferences. Preserve developer switch false in delivered code.
3. Observe actual Network panel from entering New through expanding sections, clicking/Tab/Enter/Space/double-click/menu, export, pagination and cancel. GridIds 1005/1006/1032 may use chooser-metadata, preference and registered toolbar metadata only; **no `/grids/query`, distinct, export, owner-access, entity owner/record or related mutation calls for those unavailable sections**. Ordinary dropdown, form validation and upload requests remain allowed. Verify column headers from registered GridId metadata; saved preference ordering and widths, default fallback, and metadata error retains visible disabled shell; no stale account/owner metadata. All unavailable toolbar icons and All Menu disabled; section expand/collapse remains allowed. Grid cannot focus/activate via keyboard or pointer. Check no accessibility trap and status announcement. No fabricated owner keys. The parent remains editable.
4. Successfully save Employee with ordinary valid fields; existing navigation obtains persisted record and enables Phone/Address subject to original capability. Create/edit/delete legitimate Phone and Address via existing popup and verify row/query isolation. Compare failed Save (controlled validation, no persisted ID), Cancel, Back, switching saved record to Create, switching between two Employees, and account switch with delayed requests; no stale rows or editor draft. Test Photo/Resume temporary upload, save, failure/cancel with original rules. For profile history, test user with existing legacy owner grant and ADMIN without it; 1032 remains unchanged and denied profile UI stays hidden. Verify allowed profile actions/preview; no privilege expansion. Confirm Documents/Notes remain disabled before Save and enabled after authorized ADMIN Save, normal Employee other-owner denial still enforced; run DN-01 regression. GT-16 and Global Search unchanged. Keep all actual network/status evidence free of credentials.
5. Complete UI21-T01–T30 and remaining phases individually, only mark actual verified gates passed. Update 130 activity register, 360-case master and living register, preserve unrelated statuses. A01–A06 require distinct approval before implementation. Repackage cumulative, clean source, patch, verify parent and hash consistency, save in Library. Source delivery is not production certification.

Current blockers: locked npm unavailable (ENOTCACHED/DNS/timeout), .NET/SQL tools absent, connected browser unavailable. Actual browser verification did not run. No fake screenshots.

---

# DN-01 — development continuation (runtime acceptance OPEN)

Retrieve exactly `SmartOffice_DN01_20261203_SourceImplemented_RuntimeAcceptanceOpen_Cumulative.zip` from the ChatGPT Library. Verify CRC, SHA-256 and count using `SmartOffice_DN01_20261203_Integrity.json`. Read START_HERE, AGENTS, README, `docs/architecture/DN01_Developer_Guide.md`, this report directory and the 57-case register. Parent is `SmartOffice_UI20_20261203_SourceImplemented_VisualAcceptanceOpen_Cumulative.zip`, 3,531 entries, SHA-256 `d0057e4f751fa39a588b9caed5972a427ce2394df2a8ffd354960e7d7f77fd7b`. DN-01 is implemented at source, not runtime-certified. Do not reapply patch to cumulative; do not redo AR-02 or UI-20. Preserve all open historical gates and Pending Hold. No appsettings, SQL or production data edits required.

## Native and runtime closure

1. Use .NET 8, SQL Server 2019 compatibility 150, Node and locked npm. Restore actual dependencies (no lock changes). Run from project root:
   - `dotnet build server/ptsOffice.Api/ptsOffice.Api.csproj -c Release`
   - `dotnet run --project server/tests/DocumentsNotes.Admin.Smoke/DocumentsNotes.Admin.Smoke.csproj -c Release` (actual production C# policy/early guard, no SQL)
   - `dotnet run --project server/tests/Architecture.P10.Smoke/Architecture.P10.Smoke.csproj -c Release` and `dotnet run --project server/tests/Architecture.RepositoryContracts.Smoke/Architecture.RepositoryContracts.Smoke.csproj -c Release` (existing contracts); verify production DI and OpenAPI for new action, no duplicate route.
   - `npm --prefix client ci`, `npm --prefix client run typecheck`, `npm --prefix client run build:library`, `npm --prefix client run build`. Run Node contract command from `evidence/commands.txt` and verify 97 baseline check count or current equivalent.
2. Create a **new disposable** DB per `database/Utilities/00_README.md`, run `Combined_Setup.sql` in SQLCMD mode then `Initialize_Administrator.sql` and `Verify_Fresh_Administrator.sql`. Use a test credential, no migrations, PowerShell, production data, real notifications or credentials in evidence. Before optional demo data, verify standalone ADMIN has role ADMIN and no linked Employee. Install `OptionalDemo/01_Install_Optional_Demo_Data.sql`, activate both demo users per `02_Activate_Demo_Users.sql`, verify Employee IDs 1 and 2 and login codes EMP-001/EMP-002. Use a temporary isolated API environment for grants: `DocumentsNotes__Grants__EMP-002__1__Read=true`, `DocumentsNotes__Grants__EMP-002__1__Write=false`, `DocumentsNotes__AllowOwnEdit=true`; leave EMP-001 no foreign grant. Do not configure a positive ADMIN legacy grant. Optional explicit ADMIN deny for Employee 1 verifies the DN-only override. Verify health/ready and start API/React. Set `PTS_TEST_DISPOSABLE_SQL=1`, `PTS_TEST_API` (e.g. http://127.0.0.1:5089/api), `PTS_TEST_ADMIN_PASSWORD` and `PTS_TEST_PASSWORD` to isolated secrets. Never record passwords/cookies in the deliverable.
3. Execute `node client/tests/dn01-admin-access.smoke.cjs`, `node client/tests/documents-notes.smoke.cjs` (with Playwright dependency and existing fixtures), and applicable related-owner, exports, selected-pending lifecycle and AR-02 native regression checks using their own documented disposable fixtures. Run existing owner registration test fixture only in a separate disposable DB. Check ADMIN and EMP-001/002 results, wrong owner and grid contexts, version/download, lifecycle, Note Create/Patch, document batch, stale RowVersion, file cleanup and supported export formats. Confirm ADMIN denies other registered types without explicit grant and that 1032/profile access matches old policy. Do not add Note Delete.
4. Complete residual security cases: add a second active role to standalone ADMIN and verify via `/auth/me`; create a separate non-ADMIN local actor (or use native claim case) without changing ADMIN baseline; verify role revocation/case and foreign identity via native tests. Set `AllowOwnEdit=false` in disposable host and verify normal own write denied, explicit grant allowed, ADMIN write allowed; restore original isolated config. Verify nonexistent or invalid owner and unknown type; for DN-T15 obtain a real authorized owner through `RequireDocumentsNotes`, remove a fresh unused test Employee via normal Delete before starting a Document/Note write, then invoke service/repository with captured owner in a real disposable SQL test and assert existing `VerifyOwner` returns 404, no inserted rows or staged asset leaks. For concurrent deletion use controlled separate sessions and MasterDataWrite lock; assert no orphan and correct rollback. Do not drop constraints or modify production schema. Repeat wrong-owner mutation checks on existing document/note IDs and both legacy and canonical export; status 403 or existing 404 as applicable, no disclosure. Keep unrelated Phone/Address, profile upload/read and UI-20 source intact.
5. Mounted browser: login ADMIN, open newly saved Employee in Edit/Detail; Documents and Notes load without forbidden message, toolbar write actions available; perform upload/patch/download/lifecycle and note create/edit; verify owner switching, no wrong-owner data. Profile versions must retain previous visibility/rights; no new 403 noise from a previously hidden section. Login normal Employee and read-only delegate; validate allowed/denied tab state and read-only toolbar. Use existing theme, layout, scroll and controls; capture actual screenshots and network/status evidence with no secrets. Do not mark UI20 visual or AR2 browser gates passed on source tests. Previous UI20 continuation guide remains authoritative for its visual gates; AR2-T60/T62/T67 remain open.
6. Rerun the failed checks and dependent regressions after any fixes. Update current DN-01 register and master checklist (360 existing IDs, one sheet, <=5 columns), keep historical evidence intact. Do not claim production readiness without native/SQL/API/browser acceptance. Repackage cumulative/clean/patch and verify CRC/SHA and exact parent/file map. Save all deliverables in Library.

Current blockers: .NET/SQL binaries absent; NuGet DNS resolution failure, no local API host at port 5089, npm cache ENOTCACHED. New native/HTTP smoke tests were prepared but not executed; JS/TS syntax and source/pure contract checks did execute. No production DB was accessed.

---

# Historical continuation instructions (superseded baseline)

# Current UI-20 continuation

# UI-20 development continuation — visual acceptance still open

Retrieve exactly `SmartOffice_UI20_20261203_SourceImplemented_VisualAcceptanceOpen_Cumulative.zip` from Library; use its delivered integrity JSON for SHA-256 and entry count. Read START_HERE, AGENTS, `docs/architecture/UI20_Developer_Guide.md`, UI-20 comparison/implementation/129 activity register and Master workbook. Also read previous AR-02 runtime reports. Do not reimplement UI-20 or restart AR-02 migration. Source changes are already in the checkpoint. Preserve prior evidence and statuses, no old-source overwrite, no project-specific data or metadata edits without owner approval.

## Closure instructions

1. Use .NET 8 and disposable SQL Server 2019 compatibility 150, existing Combined_Setup.sql and SQL-only admin bootstrap; no migrations/PowerShell, production data or real external notifications. Restore locked npm in client (do not edit lockfiles). Run typecheck, build:library and full build; rerun both esbuild-dependent suites and the combined test command from evidence. Use Node 22 strip-types flag if required by existing Toast tests. If package restore fails, record exact error; don't mark passed.
2. Run the actual authenticated SmartOffice React + API + SQL host. Use the management-approved Contact project as visual reference separately with its own disposable data; do not copy business logic or DB. Compare at same zoom 100%, theme and Existing settings at 1920x1080, 1600x900, 1366x768, 1280x720, 1024x768, 768x1024; also check 1050/1051, 1200/1201 and narrow <=760/768 breakpoints. No production data. Capture screenshots and computed CSS/DOM evidence for each tested viewport.
3. Verify desktop 80px minimum and auto narrow heading; toolbar actions accessible, long title and en/hi; horizontal section gap 5px, vertical section spacing unchanged; 37% label above 1200, 34% 761–1200 and 41% <=760 with existing font rules. Paired gap 5px; equal columns; full-span Employee Name/Description and Preferred Contact Methods control start equals first ordinary input within 1 CSS px. Check 25px default and 28px normal pitch, tall/error rows expanding with gap. Review Employee section ordering and all 15 applicable DetailForms, especially Department, Phone, Country and Application Logs. Verify child panel sole scroll, List no extra scroll, custom grid tabs/embedded grids and Documents/Notes unaffected. Compare exact palette and search chrome; test search 0/1/many, clear, keyboard, focus, popup visibility and small screen. Inspect dark theme only if supported/configured; do not introduce it. Check accessible Home contrast; seek approval if the white glyph edge treatment is insufficient.
4. In a disposable test copy only, temporarily set `SHOW_FORM_LAYOUT_SETTINGS = true`; verify Existing, Horizontal/Vertical, all widths 2–6/12, XS/SM/MD/LG, validation feedback, reset, Done, outside/Escape and account reload/isolation; check full-width formula and normal row rhythm with every explicit preference. Restore `false`, test final hidden state and check hashes. Do not reset real users' preferences.
5. Run real Save/Cancel, validation, read-only, keyboard and controls regressions, notification and related-grid behavior. Close AR2-T60 visible Error Toast after controlled Country failure, T62 Logs read-only detail and GT-16 navigation, T67/RT14 representative authenticated browser flows only with actual mounted evidence; preserve independent logging and rollback. Follow AR-02 closure guide for SQL/API and rerun relevant checks, no broad unrelated historical test campaign.
6. Fix reproduced defects selectively and rerun affected checks. Recheck source protections and no held work. Update UI20 129 activity register and master 360-case workbook in place (one sheet, <=5 columns; preserve IDs and unrelated statuses), runtime register and reports. Only mark tested gates Passed with evidence. Repackage cumulative, clean and patch archives and save exact Library records; verify CRC/SHA/entry count and consistency.

Current limitations: missing locked npm dependencies (offline cache/registry DNS), no .NET/SQL in current environment, no connected browser, Chromium launch timeout, no full build or mounted before/after screenshots. No source-only surrogate counts as visual acceptance. No approval is pending for the ten design decisions; ask only if actual conflict or project data change is discovered.

---

# Historical handoff (do not use as current baseline)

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

## Historical NT-01 branch evidence

- NT-01: approved A.2 compact Bell popup source changes, nine scoped geometry tokens, localized count, severity icons, accessible unread indicator, More menu and horizontal footer. Existing BS ActionMenu keyboard handling extended opt-in; outer Escape remains disabled while More is open. Existing notification service/API/SQL/AppSettings/critical locks/Toast unchanged.
- Final available automated test run: 425 passed; eight esbuild-dependent suites could not start. 10 Chromium CSS geometry fixture scenarios passed. 15+2 module audit, 574 BS consumers/zero violations, 141 SQL manifest files passed. Three changed TSX files transpile without syntax diagnostics. npm registry DNS failure prevents dependency restore; semantic typecheck, builds and authenticated mounted test remain blocked; do not mark them accepted.
- Historical branch checklist: `docs/verification/nt01-notification-popup-20261202/SmartOffice_Master_Verification_Checklist_NT01.xlsx` (244 tasks, one sheet, five columns). Current evidence and blockers in NT-01 report and living register. Read previous AC-01 context below as history. GR-01/config cleanup not implemented.

---

# Development continuation — AC-01

## Completed source candidates and current acceptance
- UI-20 common Grid All pagination correction: max batch 100 or smaller configured maximum. Exact Employee runtime error not independently reproduced.
- UI-21 notification cross-workspace navigation and ADMIN publishing correction. Delegation remains disabled; existing security checks retained.
- AR-01: 30 primary repository contracts, two documented narrow session/streaming boundaries, operation-group comments, single-line ordinary AddScoped. Preserve methods, transactions and DI lifetimes. External generator source absent.
- AC-01: AppColumns.ChoiceGroupId INT FK; stable predefined group IDs 1–5; numeric API, repository and BS control contract. GroupKey retained for descriptive/localization and catalog by-key read; ChoiceValueMode unchanged. Combined_Setup.sql regenerated; revised Base hashes authoritative.
- Latest AC-01 evidence: 397 Node tests passed, 8 suites blocked at startup (missing esbuild); 4 new AC-01 tests, 61 targeted tests in earlier run; module audit 15 primary + 2 embedded, BS 574 consumers / zero violations, SQL manifest 141 files. Different historical test selection counts must not be compared as direct regressions. No tests rerun during this handoff.
- Native .NET SDK/build, semantic TypeScript/frontend build, SQL Server fresh setup and authenticated browser/API runtime remain unverified/blocked in previous environment. Do not promote source verification to runtime acceptance. Master workbook: 232 checks, one sheet, five columns; keep reusable and do not mark unexecuted items completed.

## Mandatory ongoing standards
Reuse existing my-bs-controls; follow Department, Employee, Phone reference modules and all permanent UI rules. Preserve horizontal layouts, approved theme, scroll ownership, GridId, search, toolbar registration/visibility, toast and localization conventions. Use React/.NET/Dapper/SQL Server 2019 compatibility 150 architecture; fresh DB setup only, SQL-only ADMIN bootstrap, no migrations or PowerShell; all application SPs uppercase USP_ prefix; preserve Base/Integration/Project ownership. Permission/Authorization module remains Pending Hold; no expansion of scope. Preserve approved AR-01 and AC-01 contracts and generator guidance. Keep deferred GR-01 and config cleanup out of implementation until authorized.

## Workflow
For each next requirement: inspect actual source, identify root cause/dependencies, discuss proposal, create detailed sequential plan, obtain approval before implementation, update permanent rules where applicable, implement and re-audit, correct executable failures, distinguish source/build/runtime gates and report blockers. Deliver latest Clean Source ZIP and Cumulative Development ZIP; make generator-specific handoff when architecture changes require it. Do not alter unrelated functionality. Keep master verification workbook single sheet, maximum five columns. No source changes at initialization.

## Latest source candidate — LG-01 (2026-12-02)
Owner approved the 23-task consolidated logging plan. Source corrections, optional structured context, tests, permanent rules and two-section log viewer fields integrated. See latest LG-01 report and acceptance matrix. Native SDK, SQL and locked frontend dependencies unavailable here; reopen affected MR015/MR075, build and runtime gates. 292-row reusable Excel retains all 232 baseline rows plus 60 LG-01 detailed checks. Historical acceptance is not a current pass. No DB, appsettings, DI, authorization or business SQL changes. Historical LG-01 branch; continue from merged LG-01 + NT-01 ZIP, not either branch. External generator implementation deferred.
