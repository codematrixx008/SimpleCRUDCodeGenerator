# UI-20 — Implementation and combined verification report (3 Dec 2026)

**Delivery state: Source implementation candidate; actual visual acceptance and full build blocked.** All ten approved decisions are represented in source (including keeping settings hidden). No old file was blindly copied. Both parent archives CRC/SHA verified. Eight application source files changed; four test files changed/added (three superseded expectations and one seven-test UI-20 suite). No database/project-specific data or business logic was modified. 1351 protected files byte-identical (server, database, BS library, business-module source, form preference state and package locks).

## Implementation

- Shared semantic palette, Home styling, responsive label ratio and 5px detail/paired form tokens.
- `AppWorkspace` detail-panel marker: only registered Detail leaves with non-list layout; shared section gutter and canvas. Current module markup, page hooks, routing, grids, scroll ownership and form fields unchanged.
- Normal detail row minimum uses existing row budget minus the 3px gap; grid `minmax(..., auto)` allows validation and tall content. No fixed control height imposed beyond the existing compact control system.
- Desktop 80px minimum and colon for Employee translations; preserve generic heading and small-screen auto sizing.
- TopNav search styling uses BS controls; maintain its existing callbacks and accessible focus.
- Retained popup and account defaults/preferences; old/current popup CSS comparison after Gc/Bs normalization: True. All existing UI-20 FS01–FS12 items tracked.

## Actual execution results

| Check | Observed result | Evidence |
|---|---|---|
| Focused tests (16 files) | 109 passed, 0 failed | `evidence/targeted-contract-tests.log` |
| Combined tests (25 files; overlaps focused suite) | 173 passed; 2 suite-load errors, both missing esbuild; also reproduced on unmodified parent | `evidence/combined-contract-tests.log`, `baseline-dependency-blockers.log` |
| New UI-20 source contracts | 7 passed (included above) | combined/targeted logs |
| Module audit | 15 primary + 2 embedded, 110 module TSX; pass | `check-module-structure.log` |
| App BS consumer audit | 574 TS/TSX; 0 violations | `check-application-controls.log` |
| SQL manifest | 141 classified files, Base hashes and USP names pass | `check-database-manifest.log` |
| Changed app source syntax | 8 passed; global TS 5.8.3, PostCSS and JSON parse; syntax only | `changed-source-syntax.log` |
| Locked npm restore | Offline ENOTCACHED; network attempt timed out; registry DNS unresolved | `npm-ci-offline.log`, `npm-ci-network.log`, `environment.log` |
| Full typecheck/build | Attempted `npm run build`; dependency-resolution failures (React, router, BS, Vite) before production build; not certified | `client-build.log` |
| Connected browser and local Chromium probe | Extension unavailable; headless launch timed out 124, no page acceptance | `browser-connection.log`, `chromium-probe.log` |
| Native/SQL/API rerun | .NET/SQL binaries unavailable; backend unchanged, prior evidence retained | `environment.log`, previous AR-02 reports |

A prior initial run needed Node 22's `--experimental-strip-types` for existing Toast test; rerun with flag passed. The other 2 blocked test files require `esbuild` (and module-session wiring additionally React/JSDOM), not newly observed product failures. Do not treat 173 as 173 independent browser gates. No actual mounted browser screenshots were produced. Earlier AR2-T60 Partial, T62 Blocked, T67 Blocked/RT14 stay open; prior native checks are historical, not newly run. UI-20 affects heading, palette, search chrome and Detail geometry, so relevant historical UI/build gates are reopened in the current Master workbook.

## Detail inventory (all forms use BsPageColumns; unchanged source)

- `client/src/modules/addresses/form/AddressDetailForm.tsx`
- `client/src/modules/appChoices/form/AppChoiceDetailForm.tsx`
- `client/src/modules/appChoicesGroups/form/AppChoiceGroupDetailForm.tsx`
- `client/src/modules/applicationLogs/form/ApplicationLogDetailForm.tsx`
- `client/src/modules/cities/form/CityDetailForm.tsx`
- `client/src/modules/countries/form/CountryDetailForm.tsx`
- `client/src/modules/departments/form/DepartmentDetailForm.tsx`
- `client/src/modules/employee/form/EmployeeDetailForm.tsx`
- `client/src/modules/myNotifications/form/MyNotificationDetailForm.tsx`
- `client/src/modules/notificationManagement/form/NotificationManagementDetailForm.tsx`
- `client/src/modules/phoneNumbers/form/PhoneDetailForm.tsx`
- `client/src/modules/roles/form/RoleDetailForm.tsx`
- `client/src/modules/skills/form/SkillDetailForm.tsx`
- `client/src/modules/states/form/StateDetailForm.tsx`
- `client/src/modules/users/form/UserDetailForm.tsx`

## Decisions and limitations

The desktop/minimum breakpoints, 3px normal row gap within the approved 28px pitch, unchanged narrow ratios, retained dark foreground on other nav actions, and dark edge on white Home icon are documented implementation choices. No project-specific change requiring new approval was made. White Home contrast must be assessed in actual browser; if still inadequate, ask before departing from approved appearance. Visual alignment and complete functional regressions are not certified until mounted test gates pass. Keep all prior holds and unresolved items. See the 129-activity CSV, Master workbook (360 cases, one sheet, five columns), file-hash evidence, comparison report and continuation.
