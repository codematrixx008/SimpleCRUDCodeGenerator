# SmartOffice AR-03 — TSX-first layout and permission-ready resource identity

**Date:** 2026-12-04 | **Status:** Option D architecture approved; detailed implementation plan for execution approval. No source/database changes performed in this audit.

## 1. Authoritative inputs and audited evidence

- Project: `SmartOffice_GR03_20261203_SourceImplemented_VisualAcceptanceOpen_Cumulative.zip`, Library ID `libfile_4f45b94a0bb4819187cd95d8dd40fbd2`, SHA-256 `e2ab2dd417160f7edaa3dac9a8d42b39ef7f8dc416cc7198949ea2efa3b984b7` (recomputed from local archive in this audit). Use this exact parent, not an older snapshot. Parent describes 492 successful checks and eight dependency-blocked suites; these are historical, not new AR-03 acceptance.
- PM-01 authoritative architecture: `PM01_PERMISSION_ARCHITECTURE_V1_LOCKED.md`, Library ID `libfile_d0e42e536d648191bffc090e6b358b20`, Version 1.0. Relevant decisions: PM-V1-L05/L06/L07/L14/L23/L24/L26; open F05 (identity reuse) and F06 (catalog registration). Field-level authorization remains deferred. Do not modify locked PM-01 V1 or claim new permission enforcement.
- Read actual runtime manifest/lookup, workspace host, shared BS layout/section/navigation source, module registry, Employee and Department forms, dynamic notification form, tests, SQL hierarchy definitions and generator handoff. `AR03_Section_Identity_Migration_Register.csv` lists all 59 existing section identities and exact consumers. `AR03_File_Impact_Register.csv` contains the proposed actions (including review-only and grouped documentation rows, not a count of changed files).
- Manifest snapshot: 15 page definitions, 49 tab definitions, 59 sections, 2 row mappings, 125 total layout entries. 37 production TSX files call `getSectionMetadata`: 58 literal calls over 53 unique keys plus one computed helper in NotificationManagementDetailForm that resolves six additional identities. Five literal keys are used twice for paired branches; no literal lookup key missing from the source manifest. These counts describe the baseline static source and do not certify actual live SQL or mounted UI parity.
- Additional runtime consumers: `AppWorkspace.tsx` maps pages/tabs via `applicationLayoutIds`; BS `BsPageContainer` and `BsPageTabs` currently emit numeric DOM IDs only when the metadata map is supplied. `BsPageShell` and `BsSectionShell` render optional legacy layout IDs. Do not merely delete two files: preserve stable page/tab/section identity before removal.
- `database/SeedData/009_ApplicationHierarchy.sql` and other hierarchy seed scripts have historical comments referencing the React JSON and `scripts/generate-application-metadata-seed.mjs`. That named script is not present in this archive. Do not regenerate SQL or edit comments in protected SQL files; document the handoff provenance and new direction outside database. Actual external Code Generator source/templates are not present in GR-03 (guides only). Generator implementation is out of scope; supply an explicit emission contract.

## 2. Locked scope and constraints

Option D: retain readable `sectionId`, existing numeric `appSectionId` directly at authored TSX usage where an existing section identity applies; no active SmartOffice `layoutId` dependency unless verified essential and escalated. Use existing module.ts/ids.ts, existing page/child IDs, `componentId`, GridId, ActionId, form schema/fieldName as stable typed identities; keep namespaces separate. Do not allocate permission IDs or equate SectionID to a final permission ResourceID; resolve F05/F06 later in PM-01. No new runtime replica, no generated layout JSON or full catalog in React, no additional API call solely to resolve static IDs, no new dependency. TSX is authoritative for rendered arrangement; SQL remains generator/resource catalog. Do not create fake permission provider, allow-all guard, no-op permission service, bitmask storage, roles assignment, UI gates or database migrations. Existing authentication/authorization, owner restrictions and all business/data paths remain as-is. Shared generic BS components may expose optional identity props but must never import app auth or SQL knowledge. Keep backward compatibility for unused optional public `layoutId`/`metadataLayoutIds` props in BS library if external compatibility cannot be established; remove active app usage, not necessarily public API. Audit compatibility consumers and mark deprecation if needed, never retain a hidden SmartOffice lookup.

Visual: grouped left/right BS columns with multiple controls, full-width groups where required. Preserve original section positions, Employee Name/Description/Preferred Contact Methods full width, Employee ID and audit create/read behavior, Geography alignment, UI-20 geometry (5px gaps, 25px controls, 28px pitch, responsive/explicit preference labels, no new fixed pixel label widths), UI-22R once-only Save-first, lookup keyboard, no List page scrollbar and single detail child scroll. Preserve all callbacks and bindings. No field-specific placement selectors. Ordinary single-column forms can use one column; grids, standalone dialog editors, custom search, complex notification composition and already-correct structures are not force-wrapped simply for uniform markup. Scope is all applicable forms; exceptions documented and reviewed. Maintain original visual rows; independent stacked groups change natural focus sequence and can drift after multiline error messages. Use row bands where full width interrupts paired layout, no positive tabindex or CSS order hacks. If exact legacy row-major DOM/tab order is required, use small row groups for those cases. Approval checkpoint for any intentional keyboard order change (see P02/P05). Do not silently override FS-04/FS-14/FS-16.

## 3. Target identity model (no PM-01 implementation)

| Concept | Existing owner | AR-03 treatment | Future PM-01 usage |
|---|---|---|---|
| Module/page parent | module.ts / ids.ts (e.g. Employee 1000, Department 1100) | Preserve; derive from existing context | map to typed resource |
| Child tab | existing registered child ID/componentId (1001,1002,1003,1004 etc.) | Preserve numeric IDs and DOM attributes independent of layout JSON | tab/mode resource mapping |
| Section | sectionId and direct appSectionId (e.g. employee-details 100201, department-detail 110201) | retain exact existing values on every applicable branch | selective section capability, not automatic grant for each section |
| Layout node | AppLayoutMappings.LayoutID | SQL only; remove unused active React props after audit | logical DB hierarchy for resource reconciliation, not visual-layout permission key |
| Field | existing schema/form binding `fieldName` | retain semantics and data-field attributes; scope by logical entity/field, not DOM position | later field permission design, aliases/derived values must be explicitly resolved |
| Grid/actions | GridId, sectionToolbarActionIds, registered ActionId | unchanged | permission-resource binding later |

`fieldName` is not globally unique; e.g. `email` may occur in several forms. Future resource identity should be stable entity/field key, not section membership or field index. Unbound presentation controls are not automatically permission resources. Existing `data-field` attributes are presentation/test hooks, not security. The future backend must independently enforce API/data/field/record access, including exports, search, caches and write payloads; no UI hiding alone. Do not implement field-level authorization under AR-03.

## 4. Exact proposed changes and removals

See both CSV registers for exact paths and all section IDs. Core paths relative to archive root:

| File | Planned change |
|---|---|
| `client/src/app/metadata/applicationMetadata.ts` | Delete after all consumers/type imports migrated and tests pass. |
| `client/src/app/metadata/applicationMetadata.json` | Delete after active tests are migrated; do not relocate a full copy to another runtime folder. |
| `client/src/app/layout/workspace/AppWorkspace.tsx` | Remove `applicationLayoutIds` import and `metadataLayoutIds` binding once numeric context-derived DOM IDs work. Preserve workspace keys, panel, toolbar, navigation, data resources. |
| `client/packages/my-bs-controls/src/page-framework/container/BsPageContainer.tsx` | Derive numeric pageId/tabId from context independent of optional legacy layout map. Preserve page host/error boundaries, active panel and scope. |
| `.../container/BsPageTabs.tsx` | Derive numeric identity from actual tab.id independent of optional layoutIds; preserve accessibility/disabled behavior. |
| `.../container/BsPageShell.tsx`, `.../application/BsModuleHost.tsx` | Review/retain compatible contracts, remove only unused internal wiring if safe. No navigation redesign. |
| `.../components/controls/customcomponent/BsSections/BsSectionShell.tsx`, `BsSectionForm.tsx`, `BsSectionGrid.tsx` | Keep readable and numeric identity props and DOM hooks. Keep optional public legacy layout prop if necessary; no permission lookup. |
| `client/src/framework/sections/ownedSection.types.ts` | Replace old AppSectionIdentity import with narrow type (prefer `Pick<BsSectionShellProps, 'appSectionId'>` or existing exported type). Do not add catalog. |
| `client/src/framework/sections/OwnedSectionGrid.tsx`, `client/src/framework/gridById/UnavailableOwnerSectionGrid.tsx` | Preserve appSectionId in both real and unavailable grids; remove layoutId forwarding; owner/query/selection/Save-first behavior unchanged. |
| `client/src/modules/addresses/sections/PostalAddressesSection.tsx`, `phoneNumbers/sections/PhoneNumbersSection.tsx`, `employee/sections/EmployeeFilesSection.tsx`, `documents/sections/AttachmentLifecycleGrid.tsx`, `appChoicesGroups/sections/AppChoiceGroupChoicesSection.tsx` | Remove dependency on old metadata type and layoutId forwarding; retain numeric section identity and original owner, form, toolbar contracts. PostalAddresses error/unknown-owner branch must still expose existing numeric ID. |
| `client/src/modules/notificationManagement/form/NotificationManagementDetailForm.tsx` | Replace computed `section(name)`/manifest lookup with explicit `sent ? ... : ...` props for each of the three sections. Preserve six distinct IDs and captions/content/actions. |
| `.../page-framework/layout/BsPageColumns.tsx`, `BsPageColumns.css` | Generic opt-in nested container-width responsive group behavior. Proposed API `responsive="container"` (name subject to implementation review); preserve existing `span`, `sm`, `md`, `lg`, `xl`, legacy layouts and viewport behavior. No app-specific selectors in BS. |
| `client/src/app/styles/app-form.css`, `app-control-bridge.css` | Generic section-group stack, paired/compact label geometry; support nested wrappers and vertical layout; preserve theme and account override variables. Modify only necessary selectors. |
| `client/src/modules/employee/form/EmployeeDetailForm.tsx`, `.css` | Preserve current business controls/props and section order; remove field-name layout selectors and paired CSS classes once shared mechanism works. CSS file not unconditional delete: used affix padding/audit row-gap must remain or migrate safely. |
| `client/src/app/styles/employee-personal-layout.css`, `client/src/main.tsx` | Candidate dead legacy Contact-like field selectors. No live TS/TSX consumer found besides stylesheet import; verify dynamic classes, distribution/fixtures/tests. Delete stylesheet and import together only if proven unused. |

The file impact register includes all 37 lookup-bearing TSX files, type-only/pass-through consumers, test and style changes and reviews. Do not delete unrelated app metadata, schemas, AppColumns, grid metadata, resource/catalog or test fixtures. Historical documentation/evidence retains old file names for traceability.

### 4.1 Department pilot — proposed actual structure

```tsx
<BsFieldScope
  schema={DEPARTMENT_FORM_SCHEMA}
  controls={{ fieldChrome: 'profile', reserveMessageSpace: false }}
>
  <BsPageColumns layout="grid">
    <BsPageColumn xl={6}>
      <BsSectionForm
        title={t('Department', 'Department')}
        sectionId="department-detail"
        appSectionId={110201}
        collapsible
        defaultOpen
        keepMounted
        bodyClassName="app-section-fields"
      >
        <BsPageColumns layout="grid" responsive="container">
          <BsPageColumn span={12}>
            <BsInputControl fieldName="code" disabled={disabled} />
            <BsInputControl fieldName="name" disabled={disabled} />
            <BsInputControl fieldName="cityName" disabled={disabled} />
            <BsDropdownControl fieldName="category" disabled={disabled} />
            <BsCheckboxControl fieldName="isActive" disabled={disabled} />
          </BsPageColumn>
        </BsPageColumns>
      </BsSectionForm>
    </BsPageColumn>
  </BsPageColumns>
</BsFieldScope>
```
`responsive="container"` is a proposed new shared API, not present now. No change to existing disabled, schema, validation, toolbar/CRUD. A single-column section need not have a redundant wrapper if direct stacking already meets approved architecture; the example explicitly shows the requested structure. Avoid adding an ID where there is no existing metadata identity.

### 4.2 Employee — preserve actual approved placement

The three paired sections currently use `@container employee-paired (min-width: 460px)` and field-name CSS; move their layout to explicit TSX groups. Keep outer `xl={6}` unchanged (side-by-side >=1200px). Proposed generic nested grid uses container width, span=6 groups stack below 460px; this breakpoint is a preserved baseline, not global viewport breakpoint. Full-width bands use generic paired-label behavior while paired mode is active; Geography's compact-wide label is special: half-column label budget at all horizontal widths, including below 460px. Example group allocation, not replacement of actual component props:

| Section | Explicit bands (in order) |
|---|---|
| Employee Details (100201) | ID / Code; Full Name full width; left Email, Website / right Phone, Active; Description full width; left Birth Date, Consent Status, Meeting Local At / right Age, Work Start Time, Meeting Timezone. |
| Employment (100202) | left Status, Employment Type, Department, Gender / right Remote Work Allowed, Source, Manager, Custom Label; Preferred Contact Methods full width. |
| Geography (100203) | one full-width group with Country, State, City and generic compact label mode (no duplicate wrapper-specific module CSS). |
| Numeric Values (100206) | left Large Reference No, Salary Amount, Quantity / right Approximate Measurement, Salary Currency, Growth Percent. |
| Notes (100208), Audit (100209), Files (100207) | existing presentation, rich text vertical scope, audit time display, Photo/Resume, file versions and row gaps retained. |

For example, use a single 12-track container with bands expressed in TSX. At narrow widths, choose a consistent group order; confirm legacy keyboard order requirements at the pilot gate. `fullName` and `description` remain full width by explicit span, not by CSS naming. Maintain actual control kinds and all special props (read-only ID, presentation validation registration, avatar callback, salary currency schema, checkbox/radio wrappers, `setField`, `keepMounted`, conditional validation, cascade, saved owner and file operations). Existing field names are authoritative; no Meeting Local At/Timezone change.

```tsx
<BsSectionForm
  title={t('EmployeeDetails', 'Employee Details')}
  sectionId="employee-details"
  appSectionId={100201}
  defaultOpen collapsible keepMounted
  bodyClassName="app-section-fields"
  actions={/* existing avatar expression unchanged */}
>
  <BsPageColumns layout="grid" responsive="container">
    <BsPageColumn span={6}>
      {/* existing read-only employeeId control, same props */}
    </BsPageColumn>
    <BsPageColumn span={6}>
      <BsInputControl fieldName="employeeCode" />
    </BsPageColumn>
    <BsPageColumn span={12}>
      <BsInputControl fieldName="fullName" />
    </BsPageColumn>
    <BsPageColumn span={6}>
      <BsInputControl fieldName="email" />
      <BsInputControl fieldName="website" />
    </BsPageColumn>
    <BsPageColumn span={6}>
      <BsInputControl fieldName="phone" />
      {/* existing labeled isActive checkbox */}
    </BsPageColumn>
    <BsPageColumn span={12}>
      <BsTextAreaControl fieldName="description" />
    </BsPageColumn>
    {/* remaining groups per table; retain actual Date, Number, radio, Time,
        DateTime and Combobox controls and callbacks */}
  </BsPageColumns>
</BsSectionForm>
```
This is a proposed excerpt, not complete compiled source. Generic shared paired-wide label policy must apply to spanning groups, not every ordinary 12/12 column. Use explicit generic layout option or data attribute; choose exact name at P02. No CSS rules by field name. Keep normal single-column labels, nested lookup chrome, RTL/localized label wrapping, vertical user preference. Avoid duplicate gaps between groups; no new per-column scrollbar.

### 4.3 Direct ID branches

Employee Phones `100204`, Postal Addresses `100205`, File Versions `100210`, Group Choices `150202`: use same appSectionId for saved and unavailable branches; no fake owner ID, no extra owner data request. Users Create/Detail both `210201`. Notification shared form:

```tsx
<BsSectionForm
  sectionId={sent ? 'sent-notification-information' : 'notification-management-information'}
  appSectionId={sent ? 230801 : 240201}
  /* original other props */
>
  {/* existing fields */}
</BsSectionForm>
```
Policy 230802/240202; Message 230803/240203. Retain distinct admin vs sent authorization and API calls. No central replacement metadata object.

## 5. Database and server impact — strictly protected

No table add/drop/alter, seed/data changes, SP/view changes, migration, rebuild of Combined_Setup, appsettings or API contract changes are proposed. Hash every server/database entry before/after; compare byte-for-byte. Actual table names/files:

| Table / object | Baseline file | AR-03 treatment |
|---|---|---|
| AppPages | `database/Tables/025_AppPages.sql` | unchanged |
| AppTabs | `database/Tables/046_AppTabs.sql` | unchanged |
| AppSections | `database/Tables/045_AppSections.sql` | unchanged; exact SectionID preserved |
| AppLayoutMappings | `database/Tables/AppLayoutMappings.sql` | unchanged; retain parent FK, layout types, column links and position data |
| AppTables / AppColumns | `database/Tables/007_AppTables.sql`, `020_AppColumns.sql` | unchanged; existing data/control schema |
| AppColumnProperties / AppGrids / AppGridColumns / AppGridSources / AppGridUserPreferences | respective existing table scripts | unchanged |
| ToolbarActions | `database/Tables/ToolbarActions.sql` | unchanged; existing runtime override |
| Users / Roles / UserRoles / UserSessions / UserAccountActivity | existing table scripts | unchanged; PM-01 implementation separate |
| Hierarchy seed/verification | `009_ApplicationHierarchy.sql`, `016_ApplicationLogMetadata.sql`, `019_UsersRolesMetadata.sql`, `020_UserSecurityMetadata.sql`, `021_UserRoleLinkMetadata.sql`, `024_AttachmentMetadata.sql`, `029_PersonalNotificationMetadata.sql`, `030_NotificationManagementMetadata.sql`, `031_NotificationAdminGrids.sql`, `033_NotificationWorkspaceTabs.sql`, `035_NotificationDraftSection.sql`, `Verification/NavigationManifest.sql` and other existing scripts | unchanged |
| Build manifest, Base hashes, sequence, Combined_Setup | `database/Utilities/DatabaseManifest.json`, `BuildSequence.json`, `Combined_Setup.sql` | unchanged; run read-only manifest checker |

Static SQL verification asserts 15 AppPages, 49 AppTabs, 59 AppSections, 125 AppLayoutMappings. These are expected counts, not a live DB query result. Keep SQL verification and server smoke tests unchanged; if pre-existing stale expectations are found, log separately, no alteration to mask discrepancy. For runtime verify read-only actual DB metadata or separate authorized disposable DB only; never change user database. SQL hierarchy does not become runtime React layout. Database visual placement values may remain historical/generator defaults when a developer changes TSX; do not silently synchronize them or treat differences as authorization failures. Identity parity must hold; visual parity is intentionally not a runtime requirement.

## 6. Sequential implementation timeline (milestones; no promised elapsed duration)

The plan is gated by outcomes, not per-file browser/upload cycles. Batch source changes; run focused checks at each milestone; combined verification at final gate. If an essential compatibility consumer is found, retain it temporarily and raise it explicitly rather than deleting blindly. Checkpoint artifacts remain cumulative; preserve old source evidence. Implementation begins only after approval of this plan.

| Phase | Activities | Dependency | Exit gate |
|---|---|---|---|
| P01 baseline | A01–A06 | approval | exact parent and protected hash map; live/reference inventory frozen |
| P02 shared layout foundation | A07–A15 | P01 | generic layout props, geometry fixtures, legacy page compatibility |
| P03 identity framework | A16–A22 | P01 | stable DOM identities independent of JSON; same navigation scopes |
| P04 identity migration | A23–A30 | P03 | all 59 section identities direct; no old type imports in migrated consumers |
| P05 Department/Employee pilots | A31–A40 | P02/P04 | approved layout/identity/validation/owner behavior, keyboard trade-off resolved |
| P06 application-wide forms | A41–A49 | P05 | all applicable forms migrated or documented exceptions |
| P07 related grids & protected flows | A50–A57 | P04/P06 | UI-21/21B/22R, GR-02/03, DN-01 and owner behaviors preserved |
| P08 tests and preventive audits | A58–A67 | P02–P07 | tests independent of retired JSON and CSS; SQL identity validation |
| P09 removal gate | A68–A74 | P08 | zero active dependency; safe removals, no duplicate runtime metadata |
| P10 combined acceptance | A75–A87 | P09 | executable full regression, no new unexplained failure; blocked gates explicit |
| P11 documentation/delivery | A88–A96 | P10 | guides, registers, verified archive/delta and handoff |

### P01 — baseline

A01 retrieve exact archive; A02 verify hash, entry count and CRC; A03 read rules and PM-01 V1; A04 freeze 59 section mapping, page/tab registry and dynamic paths; A05 snapshot protected server/database/config/lockfiles plus original UI signatures; A06 identify actual dependency/runtime prerequisites and test environment. Preserve parent as rollback. Do not rely on prior successes for new acceptance.

### P02 — shared grouped columns

A07 inspect public API, CSS export/packaging and test consumers; A08 define opt-in nested container-based span semantics preserving viewport defaults; A09 grouped stack with token spacing/row height and min-width; A10 generic mixed full-width paired label formula; A11 compact-wide all-width Geography behavior (include actual BsEntityLookup wrapper path); A12 vertical/RTL/localization/preferences; A13 preserve error/textarea/rich text/upload/checkbox heights and keyboard focus; A14 prove old outer XL and legacy two-column modes unaffected; A15 fixture tests at 320/400/459/460/540/800px section widths, 1199/1200px viewport plus label preferences Existing and 2/12–6/12. Test independent column heights, no horizontal clipping and no scroll ownership change. Proposed exact generic API names can change only to achieve simpler compatible design; document resulting contract.

### P03 — stable identity foundation

A16 inspect numeric module/child IDs and existing scope; A17 make page host emit `data-app-page-id` and panel `data-app-tab-id` independent of metadata map; A18 tabs emit IDs by level; A19 keep optional legacy BS public API if externally relied on; A20 simplify workspace import/prop; A21 retain existing section identity and type as narrow Pick; A22 verify `moduleRegistry`, `pageResources`, navigation keys, tab controls, telemetry and no authorization logic. No module.ts edits unless existing identity defect documented and approved. No new permission registry/provider. Add only minimal support for future resource resolution via existing identities.

### P04 — exact section migration

A23 migrate Department/Employee direct identities; A24 simple master forms; A25 users/roles/security sections; A26 logs and diagnostics sections; A27 My Notifications/Notification Management including computed sent/admin pairs; A28 generic owned and unavailable grid identity forwarding; A29 preserve create/read and saved/unsaved same ID; A30 verify 59 known identities incl six dynamic; detect any missing/duplicate or inconsistent mapping without inventing IDs for previously unregistered sections. Use full CSV; duplicate identity across mutually exclusive branches expected, simultaneous conflicting use not allowed.

### P05 — pilot layout

A31 Department simple single group; A32 preserve disabled and CRUD/schema; A33 Employee Details mixed groups; A34 Employment grouped controls; A35 Geography single compact group; A36 Numeric Values grouped; A37 preserve Files/Notes/Audit and rich text, date labels; A38 remove only field-name placement selectors; A39 pilot UI geometry, Create/Edit, validation errors, tab order, collapse and control focus; A40 explicit gate for natural column-major tab traversal or exact row-major exception; confirm user Name/Description full-width unchanged unless separately approved. Do not turn an illustrative example of moving Name left/right into a new visual requirement.

### P06 — other forms and special layouts

A41 Address and Phone standalone/embedded; A42 Country/State/City and cascading lookups; A43 Skill; A44 App Choice and Group including translation feature; A45 Users Create/Detail/Security and Role forms; A46 Application Logs read-only sections; A47 notification forms/compose/settings preserve conditional flows; A48 Document/Note embedded forms, search forms/dialogs review (no forced wrapper in non-section custom UI); A49 record exact layout changes/exceptions and verify every authored form's field count/order/binding. No unrelated module changes. Existing TSX control props remain authoritative.

### P07 — related sections and regression

A50 saved owner and unavailable grid parity; A51 once-only Save-first and inert toolbar; A52 Profile File Versions and Documents/Notes access; A53 related grid CRUD/owner context; A54 all grid/layout defaults incl UI-22 stretch-last; A55 GR-02 Hide/Reorder/Pin/Refresh persistence; A56 GR-03 viewport/cache (normal, All, logs no-row-cache) and selected row; A57 search/export/toolbar/authorization/notification and business validation regression. No grid state keys or cache behavior changes for layout simplification.

### P08 — active test migration and prevention

A58 migrate `application-metadata.smoke.cjs` selectors to numeric page/tab/section identity and actual collapse/dirty/owner behaviors; A59 migrate `acceptance-continuation.smoke.cjs` scope inventory; A60 four notification contract tests (phase2,3,5,workspace) to read-only SQL/source identity evidence, retain notification route/grid/seed behavior; A61 `module-session-wiring.test.cjs` remove obsolete metadata mock; A62 `ui21-create-edit.contract.test.cjs` assert direct IDs across both owner paths, no request/payload regressions; A63 `ui14-employee-layout.contract.test.cjs`, `ui18-full-width-label.contract.test.cjs` replace selector implementation assertions with TSX grouping and actual responsive/label contract; A64 `ui22-grid-form.contract.test.cjs`, `ui22r-css.browser.py` validate new nested/compact geometry and once-only message; A65 add read-only build-time audit (`scripts/check-ar03-resource-identities.mjs`, proposed) derive expected IDs from existing SQL seed/verification source and inspect TSX/registry with TypeScript AST; handle dynamic notification conditionals and duplicate branches explicitly; no runtime manifest or manually maintained full JSON fixture; fail on unrecognized binding, do not guess. A66 add focused contract and browser regression tests; A67 run existing module, BS usage and database manifest checks; add guard against reintroduced retired imports/field-specific placement CSS with legitimate non-placement selectors excluded. Preserve original assertions that protect behavior; no tests deleted just to pass. Historical fixture archives remain unchanged.

### P09 — safe removal

A68 inspect all production TS/TSX/CSS, package exports/build configs/scripts, lazy imports and active tests for old names; A69 confirm no app `layoutId` consumer remains, preserve external compatibility in shared library as appropriate; A70 remove `applicationMetadata.ts`; A71 remove `applicationMetadata.json`; A72 delete `EmployeeDetailForm.css` only if no used style remains; otherwise retain reduced file; A73 remove `employee-personal-layout.css` and its `main.tsx` import only if proven dead (no active classes incl dynamic strings); A74 run import/type/identity checks, no new runtime catalog. Preserve history and SQL comments as historical references; update active guide references separately.

### P10 — combined acceptance

A75 run targeted new tests; A76 combined application and BS suites (record suite-load failures separately); A77 client TypeScript full typecheck; A78 library and application production build; A79 mounted Department CRUD/dirty/collapse; A80 Employee Create/Edit and owner flows; A81 other forms/dialogs/notifications; A82 identity DOM and deep link/navigation across all applicable pages/child tabs; A83 responsive/theme/preference/locale and accessibility; A84 GR-02/03 + cache, grid selection/reorder/paging/export; A85 auth and owner-access smoke against authorized local/disposable environment; A86 compare every protected server/database file/lockfile/metadata and all existing field schemas/payloads; A87 resolve new regressions, document environment blockers and remaining actual runtime gates. No claim of production acceptance if build/browser/SQL unavailable. Reproduce any blocked baseline suites separately; no destructive DB tests on user data.

Commands (from project root; existing package scripts; check current runtime dependencies): `node scripts/check-module-structure.mjs`; `node scripts/check-application-controls.mjs`; `node scripts/check-database-manifest.mjs`; planned `node scripts/check-ar03-resource-identities.mjs`; `cd client && npm run typecheck && npm run build:library && npm run build`; run existing Node test suites and targeted browser scripts using project test conventions. No `rebuild:sql` or `rebuild-combined` for AR-03; SQL unchanged. Browser/runtime tests need real dependencies, running API/SQL and test login; use synthetic disposable records for state tests. Previous missing dependencies/build gates are not resolved by this plan. No external generator source available.

### P11 — permanent rules, delivery and rollback

A88 update `APPLICATION_FORM_SECTION_RULES.md` (explicit supersession of field-specific FS-14/16 implementation, retain visual contract), `APPLICATION_NAVIGATION_RULES.md`, `client/packages/my-bs-controls/BS_CONTROL_RULES.md`, `AGENTS.md`; A89 add AR03 developer guide and examples; A90 update `HANDOFF/GENERATOR_REQUIREMENTS.md` and `docs/architecture/Reusable_Module_Generator_Integration.md` (only contract, no external generator code); A91 update README/START_HERE/continuation and preserve PM-01 V1 locked file; A92 update master runtime register and existing 360-case workbook only applicable descriptions/evidence/status without changing unrelated/historical cases, plus AR-03 activity register; A93 create before/after report and full file change/removal manifest with hashes; A94 build cumulative, clean and patch ZIP (explicit deletion list; patch application cannot rely on extraction alone); A95 CRC/SHA and exact parent patch reconstruction incl deletions and protected hashes; A96 Library uploads/direct links after actual delivery, handoff with pending gates. Rollback = restore exact parent source or reverse manifest incl removed files; no SQL rollback needed. No production release label until actual acceptance.

## 7. Acceptance matrix

| ID | Check | Required outcome |
|---|---|---|
| V01 | Section IDs and names | 59 original identities map correctly, six sent/admin variants, branch reuse checked |
| V02 | Page/tab identity | all existing numeric registry IDs and DOM attributes preserved without metadata map |
| V03 | Active code | no imports/lookup of deleted files; no copied runtime layout manifest; no unused active `layoutId` dependency |
| V04 | Database | all server/database bytes unchanged, SQL manifest pass, identity-only reconciliation; expected table counts preserved |
| V05 | Developer usability | move ordinary field between columns in isolated fixture by TSX edit only; no CSS/JSON/DB change |
| V06 | Department | field controls, validation, disabled, CRUD and dirty navigation unchanged |
| V07 | Employee | Name/Description/Preferred Contact Methods full width; exact section placement; ID/audit blank in Create |
| V08 | Geometry | section-width stacking, viewport XL, 37% responsive/user ratio, compact Geography lookup, 5px gaps, row height, vertical layout |
| V09 | Accessibility | collapse, focus, labels, radio/checkbox, lookup controls, validation reveal, keyboard order per approved policy |
| V10 | Create/Edit | saved/unavailable related grids and translation gates; no duplicate prerequisite; real owner only |
| V11 | Security | DN-01, auth, owner rules, Users security and notification actions unchanged; no new permissions enabled |
| V12 | Grid | GR-02 layout persistence, GR-03 viewport/cache, selection, normal and All mode, export/order; UI-22 last-column behavior |
| V13 | Data semantics | DT-01, UTC formatting, cascade, meeting validation and existing API payloads unchanged |
| V14 | Regression | all executable source/helper checks, full TypeScript and builds, mounted application and SQL/HTTP acceptance tracked separately |
| V15 | Generator | updated TSX emission contract; no external code modifications or claims of generated-project verification |
| V16 | Packaging | deletion-aware patch reconstructs exact cumulative tree; CRC/SHA, Library retrieval/handoff verified |

## 8. Risks and decisions to carry into implementation

1. **Keyboard order**: grouped columns naturally traverse left group then right group; existing FS-04 row-major DOM order conflicts with some grouping. Preserve exact visual rows, use explicit bands, document natural traversal; seek approval for changed keyboard order or use row-band exception where legacy order mandatory. Do not hardcode tabindex.
2. **Compatibility**: no external BS consumers or separate generator inspected; keep optional generic API compatibility until proven safe; remove active SmartOffice dependency. Actual runtime consumer inventory may reveal additional ID dependencies (e.g. external automation). Do not silently remove contractual DOM IDs; layout-specific attributes have no in-app business consumer found, but legacy smoke tests rely on them.
3. **Permission identity**: existing SQL section IDs and runtime registry must be reconciled before PM-01 bindings; avoid allocating final ResourceID or permission grants in AR-03. Catalog and ID namespace exact design remain open. PM-01 section permissions selective; field-level deferred. Avoid injecting access provider that changes current authorization.
4. **Form geometry**: shared row pitch, nested lookup wrappers, full-width paired label widths and compact Geography are previous defect areas. Prefer measured browser tests and full UI confirmation, not merely regex passes. Preserve source of theme/preferences. Grouped rows with tall content can diverge naturally; do not clip content.
5. **SQL seed provenance**: old comment references deleted runtime JSON and absent generation script. Keep SQL byte-for-byte; document that new generator contract is DB-to-TSX, not React JSON-to-seed. No regeneration from changed visual layout. If later metadata needs update, separate approval.
6. **Evidence limits**: audit used GR-03 archived source, not running app or live database. Exact file removals beyond the two metadata files conditional; full source/build/runtime checks pending execution. Timing is milestone-based, no promise of completion duration. No source or SQL changes made.

## 9. Approval to execute

Option D and AR-03 direction are approved. This plan proposes 11 sequential phases, 96 activities, 16 acceptance gates. Proceed only with explicit execution approval, including grouped-column keyboard-order policy and conditional dead CSS removal. Actual permissions module (roles, masks, grants, overrides, permission cache/notifications, server enforcement, field permissions) remains separate PM-01. No database change in AR-03. Preserve latest parent and all completed upgrades.
