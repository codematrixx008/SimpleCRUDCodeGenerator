AR-03 (2026-12-04): Follow `docs/architecture/AR03_Developer_Guide.md` (AR03-R01–R12). TSX controls layout; use grouped nested BS columns and direct section IDs, retain established row-major exceptions and full-width fields. No React visual metadata replica or app layoutId lookup. SQL metadata unchanged; PM-01 implementation remains separate. Prior field-selector implementation instructions are historical; visual/focus contracts remain mandatory.

# Project UI and module structure — mandatory rules

- **Mandatory Data Grid and Toolbar rules:** Read `APPLICATION_GRID_TOOLBAR_RULES.md` before changing any grid, column menu, custom search toolbar trigger, page or section toolbar. Preserve 27px header, 0px 9px footer padding, one icon slot, viewport-safe menu, GridId and registration/visibility contracts. GT-14 governs standard action icon semantics across page, section and read-only toolbars.

- **Mandatory forms and sections rules:** Read `APPLICATION_FORM_SECTION_RULES.md` before changing any form, section, layout, validation reveal or custom search form. Preserve `keepMounted`, ownership, layout preferences, scroll contracts and all previous phase rules.

- **Mandatory navigation rules:** Read and follow `APPLICATION_NAVIGATION_RULES.md` before changing application shell, navigation, Global Search, tabs or shared BS navigation. Preserve the approved 0/1/many search behavior and independent primary/secondary scroll arrows.

- **Mandatory BS control rules:** Before changing `my-bs-controls` or any application integration, read and follow `client/packages/my-bs-controls/BS_CONTROL_RULES.md`. Maintain its regression invariants and tests; do not reintroduce previously fixed behavior.

- Always use the existing `my-bs-controls` package for all applicable interactive UI controls; do not introduce native buttons, inputs, selects, textareas or custom dialogs inside business modules. Use semantic HTML for static content, native browser hyperlinks/downloads and layout wrappers where no corresponding BS control exists.
- Inspect Department, Employee and Phone reference implementations before making changes. Primary List pages render `BsDataGrid mode="gridId"` directly, with the standard page toolbar, page hook, grid ref/state and internal grid toolbar disabled. No section wrapper around a primary list.
- Standard Detail pages use `BsModuleDetailPage`, a separate Detail Form, `BsFieldScope`, responsive `BsPageColumns` and `BsSectionForm`; related lists belong in section grids. Read-only diagnostic display uses BS field wrappers without inventing editable persistence sessions.
- Custom search forms live under the module's `search/` folder and are registered per List child in `module.ts`. Reuse the common host, existing GridId contracts and authorized context adapters. Keep the legacy search disabled.
- Inherit application field layout, label width, control size, theme and formatting. Intentional exceptions (e.g. full-width rich text) require a clear usability reason. Preserve the read-only or CRUD contract and existing security restrictions.
- Use existing architecture and capabilities first; keep changes minimal and professionally formatted. Do not rewrite working unrelated features. Keep imports, declarations and handlers logically ordered.
- Run `node scripts/check-module-structure.mjs` from the repository root, relevant contract tests, full typecheck/build and targeted UI/API/SQL tests where available. Record any blocked verification; source conformity is not runtime acceptance.

- Accounts may have zero, one or multiple active Roles. Use the local authenticated principal and existing SQL-backed session validation as authority; React roles are presentation helpers, not a security boundary. Keep independent demo Users out of production SQL and provision the first standalone administrator through secure bootstrap.

- Database and initial administrator setup must use SSMS-compatible SQL utilities under `database/Utilities`. Do not add PowerShell wrappers for database setup. Keep credentialed account setup separate from Combined SQL; never store plaintext production credentials or overwrite an existing administrator.

## Living verification register — mandatory

- Maintain `docs/verification/Master_Runtime_Verification_Register.md` throughout development. After each module/change, append its new verification and pending cleanup requirements with stable IDs, and after every test run update the same register and relevant detailed checklist with actual results, evidence, blockers and retest outcomes. Preserve unresolved tasks and historical evidence; reopen affected checks when source changes. Include the current register in every cumulative source handoff. Do not claim runtime acceptance based on source checks.

- When replacing an implementation, audit the entire obsolete chain (controllers, interfaces, repositories, SQL, models, DI, UI, settings, tests). After owner-approved retirement, remove redundant production paths in the same cumulative source; do not leave a duplicate or unapplied patch. Permanent default features must not have an unnecessary always-true enable setting. Preserve genuine custom provider, authorization and independent feature settings. Keep native verification and external migration gates explicit in the living register.

## Database ownership and coding rules

Keep one SQL object-type folder structure. Use `USP_` for every application-owned stored procedure and matching references. Follow four-space indentation, uppercase SQL keywords, explicit schemas and professional SQL formatting. Read `database/Utilities/DatabaseManifest.json` and `docs/architecture/database-standardization/Implementation.md`. Generator must never modify Base SQL or trusted hashes; Integration is extendable and Project is generated. Run `node scripts/check-database-manifest.mjs` before rebuilding combined SQL. Fresh database only.

- Browser autocomplete is governed by BS-08 in `BS_CONTROL_RULES.md`: use explicit `autoComplete`, schema `AutoComplete`, or existing provider defaults. Never reintroduce blanket hardcoded off or couple browser autofill to application option search. Keep internal utility inputs and authentication hints on their separate policies.

- Keyboard interaction and fast data entry are governed by BS-09 in `client/packages/my-bs-controls/BS_CONTROL_RULES.md`. Preserve one primary Tab stop for ordinary compound fields with keyboard equivalents, native text editing, independent action access, option identity, popup cancellation and configurable policy. Run keyboard and earlier regression gates before delivery.

### UI regression verification (UI-01–UI-13)

Before modifying application shell, page tabs, shared control geometry, trailing actions, focus styling or popup placement, read NAV-R08/NAV-R11, FS-10/FS-13, BS-10/BS-11 and GT-11/GT-13 together with BS-08/BS-09. Run reusable UI regression cases U-T01–U-T22 (or their existing deduplicated equivalents) and previous verification gates. Source/static/CSS fixture evidence is not real runtime acceptance. Record new and reopened issues in `docs/verification/Master_Runtime_Verification_Register.md`; no blocked test marked Passed or Done.


### UI-14 and Employee field layout
Follow corrected BS-10 action semantics (List = Manage; Search magnifier = Lookup Browse/Search/Select) and FS-14 approved row-major Employee form arrangement. Keep existing action callbacks, optional Manage visibility and all previous rules. Do not implement deferred permission logic. Verify new and existing Employee records, responsive fallback and shared lookup consumers.


**UI-14–UI-16 locked:** Follow BS-10 for distinct Manage (List) and Lookup (Search) icons, NAV-R12/FS-15 for non-List child padding `10px 0`, and FS-14 for row-major Employee horizontal field arrangement. Numeric Values stays in the existing right-hand section position; no section relocation.

- **UI-17 operation feedback (approved design, implementation pending):** Read BS-12 in `client/packages/my-bs-controls/BS_CONTROL_RULES.md` and `docs/verification/toast-ui17-20261201/Sequential_Implementation_Plan.md` before changing toast, operation outcomes, API feedback, grid messages or form status. One existing typed BS Toast system; 2000ms default; preserve inline validation and independent persistent notifications.

**UI-18 locked:** Follow FS-16 in `APPLICATION_FORM_SECTION_RULES.md` for paired full-width horizontal fields: preserve the first-column label width and control start, span only the editable region, use shared gap/ratio geometry, and re-verify responsive and explicit label preferences. Do not move fields or sections to correct label geometry.

- **All pagination (GT-15):** Shared BS remote grids must translate the `All` sentinel to positive batches of at most 100 (or the smaller configured maximum). Preserve existing infinite-window behavior, numbered page sizes and server validation. Re-test Employee, Department, Phone, diagnostic and lookup grids; keep actual runtime acceptance separate from source checks.

- **UI-21 notification navigation:** Follow NAV-R13 for global cross-workspace actions. Keep persistent notification, critical lock and BS Toast independent. Project ADMIN publishing is enabled by explicit configuration; server ADMIN/local-account checks remain mandatory. Do not enable delegated publishing or invent eligible role codes without owner approval. Keep same-origin authenticated SignalR and existing polling fallback; verify on the deployed URL before accepting delivery.

## Repository architecture (AR-01)

Read `APPLICATION_REPOSITORY_RULES.md` before any .NET repository, controller, service, DI or generator changes. One flat primary `I<Module>Repository` per repository; simple operation comments, matching method order, single-line ordinary `AddScoped` registrations. Keep the existing internal session and SQL streaming boundaries documented in REP-09; do not widen types or create duplicate scoped instances. The former Query/Write split is superseded. Run the AR-01 regression contract tests plus compiled repository and dependent smokes; source checks are not runtime acceptance.

## App Choices identity (AC-01)
Read `APPLICATION_APP_CHOICE_RULES.md`. Numeric GroupId throughout choice relationships and bindings; readable GroupKey is catalog/localization metadata only. Preserve the approved Base and Integration seed IDs and independent ChoiceValueMode.

## Application logging (LG-01)
Read `APPLICATION_LOGGING_RULES.md` before changing logging, exception handling, request middleware or generated logging code. Preserve selected `params` context, original exception origin, request correlation, safe redaction and centralized persistence. Method tracking is optional; error capture is independent. Preserve existing BS read-only two-section Logs detail. Do not mark source checks as native acceptance.

## Notification Bell popup (NT-01 — approved A.2)

- **NT-R01/R02:** Use the existing `AppNavbarPopup`, `BsAnchoredPopover`, `BsButtonControl`, `BsCheckboxControl` and `BsActionMenu`; compact A.2 layout, 355px desktop width, content-driven height, 6px anchored gap, 4px radius. Do not introduce a new popup engine.
- **NT-R03/R04:** Reuse application typography and effective BS semantic colors; only notification-scoped geometry/density tokens. Inline title/count and filter/count, compact item rows with severity icon/text and accessible unread indicator; no unrelated theme or page styles changed. Preserve 24px minimum desktop targets and larger coarse-pointer targets; do not shrink interaction areas to match an illustration.
- **NT-R05/R06:** Four single-line category buttons when space permits; horizontal footer View all/New; eligible snapshot-read and Operations in More. Ordinary popup has only content scroll; very short viewports may use a single shell scroll instead. Keep full labels/actions reachable, including localized and zoomed layouts.
- **NT-R07/R08:** Existing navigation/dirty guard, category, filter, cursor, read/snapshot, retry, account/publishing/operator access and live/poll behavior retained. More menu keyboard navigation is an opt-in shared BS enhancement; first Escape closes More, subsequent Escape closes Bell. Operator-only Operations remains a separate no-opener tab. Test mounted keyboard/focus and viewport behavior; a CSS fixture is not runtime acceptance.
- **NT-R09/R10:** Persistent notifications remain independent from BS Toast and mandatory/strict critical lock. Do not change SQL, API, AppSettings, delegated publishing or permission scope for presentation. Read `docs/verification/nt01-notification-popup-20261202/Implementation_and_Verification.md` in cumulative handoff; complete blocked/pending gates before production acceptance.

- GT-16: normal GridId record navigation uses schema IsLink and onOpenRecord. Preserve custom renderers for independent actions and display; see `docs/grids/Grid_Cell_Renderer_and_IsLink_Developer_Guide.md`. Never nest interactive renderer inside a schema link.

## AR-02 source candidate
Read `APPLICATION_SERVICE_DATABASE_RULES.md` and the latest AR-02 report. Controllers call module services; all seven coordinated master-data services use the scoped owning executor. No public session or borrowed API; keep only documented provider-owned exceptions and the guarded internal bridge. Preserve business SQL, access checks, locks, independent logging and all previous upgrades. Native acceptance is not complete; follow the targeted Work Mode guide rather than repeating unchanged UI tests. No external generator changes or permission expansion.


## UI-20 visual consistency (2026-12-03)
Read `docs/architecture/UI20_Developer_Guide.md`, NAV-R14, amended NAV-R11 and FS-17 before changing UI layout/theme. Management-approved old project is visual reference only. Selective adoption, no blind overwrite; user approval required for project-specific data/metadata/business changes or unresolved conflicts. Preserve AR-01/02, AC-01, LG-01, NT-01, GT-15/16, Pending Hold. Browser acceptance remains open; source checks are not runtime verification.

## DN-01 — Employee Documents and Notes owner authorization

Follow [DN-01 Developer Guide](docs/architecture/DN01_Developer_Guide.md). Dedicated Employee Documents/Notes ADMIN role policy only; retain legacy access for profile versions, Addresses, other owner types, and all owner/transaction validation. No broad permission work.


- **UI-21:** Follow `docs/architecture/UI21_Developer_Guide.md` and CV-R01–CV-R12 in `APPLICATION_FORM_SECTION_RULES.md`. Keep unavailable related sections visible without owner data calls; preserve permission/configuration and saved-profile access.

## UI-21B approved application-wide adoption
Follow `docs/architecture/UI21B_Developer_Guide.md` and existing CV-R01–CV-R12. Phone/Address display-only IDs, consistent Users Create/Read field order, metadata-only Group 1007 shell until matching loaded owner, localization feature gate independent of saved-owner availability, and stable Document file regions with unbound disabled upload. Keep server/database and existing permission rules intact.

## UI-22 mandatory regression prevention
Follow GT-17 and FS-18: inherit BS last-column stretching; never add application fixed/legacy width overrides. Use the shared compact-wide opt-in only where intended; match actual wrapped BS fields. UI-22R requires a single grid-internal prerequisite text and named non-inert status wrapper, and the shared accessibility utility for other hidden text. Keep UI-21 disabled-owner safeguards. Run the UI-22 contracts and mandatory BS consumer audit (including GT-17), full builds and actual visual closure where available. See `docs/architecture/UI22_Developer_Guide.md`.


## DT-01 — Date/time caption standard
Follow DT-R01–DT-R10 in `docs/architecture/DT01_Developer_Guide.md` (repository-root path). Use simple localized captions for preference-formatted instants, preserve explicit raw UTC labels, use existing formatters and numeric GridId catalog keys, retain value kinds and business semantics, and require approval for metadata or other formatting changes.

**GR-02 locked:** Follow GR-R01–GR-R10 in `APPLICATION_GRID_TOOLBAR_RULES.md` and `docs/architecture/GR02_Developer_Guide.md`; first load/explicit Refresh only for configuration, active column layout independent of data refresh, existing preference scope and metadata restrictions preserved.


## GR-03 locked viewport retention

Follow GR03-R01–GR03-R10 in `docs/architecture/GR03_Developer_Guide.md`. Use session-scoped view anchors and existing cache provider, not per-module scroll hacks or persistent row caches. Restore direct page and real row geometry; preserve GR-02 configuration boundaries, authorization and bounded windows. No viewport preference writes. Keep actual mounted/cache acceptance distinct from helper/fixture evidence.
