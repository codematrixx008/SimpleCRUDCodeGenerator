# UI-22 — Shared Grid and Form Alignment (2026-12-03)

## GT-17 — Shared last-column sizing (mandatory)
- The BS Enterprise DataGrid owns the default `stretch-last` width mode through `BS_DEFAULT_COLUMN_WIDTH_MODE` in `core/gridColumnWidthLayout.ts`. Both the base grid and GridId adapter use that constant. Application lists do not need a sizing prop.
- Preserve configured widths, ordering, visibility, pinning, column resize/auto-fit and account preferences. Only the displayed last visible data column consumes extra viewport width. Preserve genuine overflow; never save the derived stretch width to persisted state. Do not force equal widths.
- Application source must not opt out through `columnWidthMode="fixed"`, fixed config literals or legacy `stretchColumns`. The existing mandatory BS consumer audit checks explicit literal overrides and legacy property usage. It does not replace code review of dynamically constructed configuration. Generic library compatibility modes remain; the existing intentional `fit-last` compact owner section policy remains, with the last column still stretching when space is available.
- Phone and Address List now inherit the shared default; unused legacy flags were also removed from Employee, Application Logs and the owner-section adapter. No database metadata or API changes.

## FS-18 — Compact wide-field alignment and accessible empty state
- UI-22R supersedes the original 460px compact-wide restriction and direct-child selector. Apply the paired label width to actual direct and wrapped lookup fields in opted-in horizontal sections; retain vertical and unopted behavior.
- Use `emptyText` as the sole visible prerequisite and a named non-inert status wrapper rather than separate duplicate text. Shared `.sr-only` is available in both portable and legacy styles for other accessibility announcements. See `UI22R_Developer_Guide.md`.
- This is presentation only. Keep UI-21/UI-21B saved-owner guards, DN-01 authorization, Create/Edit geometry, toolbar disabling, metadata-only preview requests, server/API/database and business behavior. No dummy owners, permission changes or new components.

## Closure
Run source contracts and three audits; restore locked dependencies and perform full typecheck/build and mounted browser verification. Open Phone/Address/Department/Country List, test widening/narrowing, hide/reorder/resize columns, pinned columns, real overflow and preferences. In New Employee inspect Phone Numbers, Postal Addresses and Profile File Versions; confirm one visible message inside the grid, disabled operations, no owner data call. Verify Group Choices likewise, then saved owner behavior. Check Geography in New/Edit, desktop/narrow, horizontal/vertical, user label overrides and country/state/city cascade. Check Global Search status is visually hidden and accessibility remains. Preserve previous runtime gates.
