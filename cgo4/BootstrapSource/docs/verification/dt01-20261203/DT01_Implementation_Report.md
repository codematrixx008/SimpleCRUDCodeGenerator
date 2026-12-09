# DT-01 — Date/time label standardization and formatting audit

## Baseline and scope
Exact UI-22 parent: `SmartOffice_UI22_20261203_SourceImplemented_VisualAcceptanceOpen_Cumulative.zip`, 3,629 entries, CRC clean, SHA-256 `19e016601cb2263bb72054dfbecf705b89d790e333d469b928e6ddf8023e69a7`. All eight revised proposals and DT-R01–DT-R10 apply. User confirmed that the User Detail value already changes with the selected timezone. This release changes captions, not value formatting. Source-only acceptance is not a mounted browser pass.

## Implementation
| ID | Result | Status |
|---|---|---|
| DT01-01 | User Create/Detail captions: Activated At, Created At; read-only bindings, field identities, UTC storage and instants retained. | Implemented at source |
| DT01-02 | Simple EN/HI labels; Employee audit and formatted Log timestamp remove appended zone suffix; Log search From/To labels simplified without changing instant semantics. True raw UTC labels stay explicit. | Implemented at source |
| DT01-03 | User Security: Activated At, Password Changed At, Locked Until; boolean Activated status unchanged. | Implemented at source |
| DT01-04 | Inspected module schemas, DateTime controls, direct timestamp displays, Employee audit, notification display and compose, log search/detail. See findings below. | Source audit; mounted checks open |
| DT01-05 | Existing GridId localization catalog updated for 61 English timestamp captions (37 corresponding Hindi captions changed, other Hindi values already suitable); 4 other temporal Employee captions audited and retained. No SQL changes. | Source implemented; mounted/export checks open |
| DT01-06 | Existing BsConfigProvider, BsTemporalInput, useBsFormatValue and BsBaseDataGrid formatting retained; actual formatter helpers exercised. | Source and helper checks pass |
| DT01-07 | All 598 server/database files, all BS library implementation files (rules documentation extended), API properties and lockfiles unchanged. | Hash checks pass |
| DT01-08 | DT-R01–DT-R10 documented; approval-only findings listed. | Completed |

## Source-level formatting inventory
| Area | Source evidence / path | Finding |
|---|---|---|
| User Create/Detail/Security | users/config/user.schema.ts; userSecurity.schema.ts; UserCreateForm.tsx | DTM/instant read-only timestamps, presentation-only placeholders. No conversion change. |
| Account preference provider | app/providers/AppProviders.tsx; framework/state/dateTimePreferences.ts | BsConfigProvider receives current account dateTime preferences. |
| Employee | employee/config/employee.schema.ts; EmployeeDetailForm.tsx | date, time, localDateTime explicit; audit instants use formatTemporal with effective timezone. Only labels changed. |
| GridId and chooser | BsGridIdAdapter.tsx; BsGridColumnChooserDialog.tsx; UnavailableOwnerSectionGrid.tsx | Existing numeric GridId.ColumnId localization path handles display labels without SQL edits; unchanged shared formatter uses dataType and valueKind. |
| Employee GridId 1010 | database/SeedData/005_GridMetadata.sql; 027_AppColumnMetadata.sql; gridQuery.mapping.ts | Birth Date (83717) is date; Created/Modified are datetime/instant. Work Start Time (83718), Meeting Local At (83719), Recorded At (83722) are text in grid metadata, so the standard temporal cell branch is not guaranteed to run. Approval needed before any metadata or formatting adjustment. |
| Logs | applicationLogs/sections/LogInformationSection.tsx; ApplicationLogSearchForm1.tsx | Formatted log timestamp now Created At; separate raw UTC time retained intentionally. Search labels From/To simplified; instant criteria unchanged. |
| Personal notifications | myNotifications/form/MyNotificationDetailForm.tsx; AppNotificationBell.tsx; NotificationHistory.tsx | Existing formatTemporal paths retained; simple timestamp labels standardized where applicable. |
| Notification Management detail | notificationManagement/form/NotificationManagementDetailForm.tsx | startsUtc/expiresUtc shown directly as raw string with explicit UTC captions. Do not relabel as local/preference formatted. Approval required for any conversion. |
| Notification drafts/compose | NotificationDraftsSection.tsx; NotificationComposePage.tsx | Local grid datetime caption Updated At; native datetime-local schedule behavior and conversion remain unchanged; compose local-time labels preserved. |
| Documents/Notes/Role/Session/Version/Notification grids | EN/HI grid.json and corresponding SeedData scripts | Standardize only timestamp columns; count columns and boolean state remain untouched. |
| Exports | server/ptsOffice.Api/Localization/UiLanguageCatalog.cs; Modules/Exports/Services/GridExportService.cs | Existing localized-header path consumes catalog; raw-header mode remains intentionally raw. Runtime export acceptance not executed. |
| Record preview | BsRecordPreviewContent.tsx and existing Employee preview validation | Existing formatter path retained; mounted preview acceptance not executed. |

### Explicit approval gates — no changes made
1. DT-A01: optional SQL caption synchronization for AppGridColumns / AppColumns, including GridId 1010 Created Utc/Modified Utc, 1011 Created Utc, 1024 Activated/Created and User form metadata. Existing catalog is sufficient for standard localized UI; raw SQL metadata and raw exports remain unchanged. Review `DT01_Grid_Metadata_Review.csv` (prior catalog captions, not live database values; validate SQL rows before deciding).
2. DT-A02: GridId 1010 columns 83718/83719/83722 are text; review actual rows and declared semantics before changing metadata (time/localDateTime/instant respectively, only if verified). Meeting Local At and Meeting Timezone business validation remains ON HOLD, not part of this proposal.
3. DT-A03: Notification Management raw starts/expires timestamps. If approved, use existing formatter with instant semantics and then remove explicit UTC suffix. No change in this checkpoint.
4. DT-A04: Application Logs raw UTC diagnostic field is intentional; preserve unless explicit approval to change diagnostic representation. Log search label simplification does not change range timezone interpretation.

## Verification
- 416 application tests passed (including 6 new DT-01 contracts/helper cases); 50 BS library tests passed = 466 distinct successful checks. Eight application suite loads failed for missing esbuild. Exact UI-22 parent produced the same eight failed suite loads and 410 successful checks; no newly failing executed assertions observed.
- Nine changed TS/TSX files transpiled without syntax errors. Four JSON localization catalogs parsed and were checked by key. 114 catalog string changes total (12 EN common, 4 HI common, 61 EN grid, 37 HI grid).
- Module structure (15 primary, 2 embedded), BS application consumer audit (576 files, zero violations) and SQL manifest (141 files; Base hashes, procedure naming) passed.
- Actual shared formatter helper verified UTC, Asia/Kolkata, America/New_York, 12/24-hour format, day rollover, date-only, time-only and local datetime semantics; no formatter source change.
- `npm ci --offline` failed ENOTCACHED; registry DNS lookup failed; `npm run build` failed due to missing dependencies. Full semantic typecheck, Vite build, actual UI/exports and native server/SQL acceptance not run or blocked. Do not infer runtime acceptance from helper tests.
- Updated master workbook retains all 360 original case IDs, one sheet, five columns, existing statuses. Five applicable expectation descriptions and current-stage note updated; actual runtime acceptance remains unpromoted.

## Runtime closure
Restore locked dependencies, rebuild API to copy localized GridId catalogs to UiCatalog, rebuild client, restart; login and select UTC/Asia/Kolkata with differing date/time formats. Check User Create/Detail/Security (including empty placeholders), Employee audit and Grid 1010, Department Grid 1011, document/note/version and notification grids, column chooser, Logs formatted and raw values, EN/HI and localized export headers. Confirm raw headers remain raw, account values unchanged, dates and wall-clock time not shifted, and prior UI-22/DN-01 regression gates preserved. Run previously blocked suites and production build. No database migration or fresh setup required for DT-01 labels. Pending Hold and existing acceptance status remain unchanged.
