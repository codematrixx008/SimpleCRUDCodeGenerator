AR-03 (2026-12-04): Follow `docs/architecture/AR03_Developer_Guide.md` (AR03-R01–R12). TSX controls layout; use grouped nested BS columns and direct section IDs, retain established row-major exceptions and full-width fields. No React visual metadata replica or app layoutId lookup. SQL metadata unchanged; PM-01 implementation remains separate. Prior field-selector implementation instructions are historical; visual/focus contracts remain mandatory.

# SmartOffice — mandatory application navigation rules

Approved Phase 4, 2026-12-01. Applies to all application navigation and shared BS navigation components. Read with AGENTS.md and `client/packages/my-bs-controls/BS_CONTROL_RULES.md`. Changes require regression checks; retain unresolved native acceptance gates.

| ID | Mandatory contract |
|---|---|
| NAV-R01 | Preserve approved original-reference bright blue theme and Phase 2/3 control contracts. Use existing BS controls, application tokens, localization and registered module/page/toolbar architecture; never restore entire historical files blindly. |
| NAV-R02 | Navigation uses mobile widths up to 768px and complementary desktop widths above 768px. Keep CSS and matchMedia aligned; unrelated business form breakpoints remain independent. Search wrapping, header offsets and footer must not cause whole-page horizontal overflow. |
| NAV-R03 | Keep Home and navbar actions accessible. Sidebar expanded/collapsed menu alignment and active-item visibility must work, with its own vertical overflow. Preserve access restrictions. |
| NAV-R04 | Mobile drawer uses shared BS dialog. No no-op collapse control. Suspend for dirty confirmation; on Cancel restore drawer/focus, on accepted navigation close it, on desktop resize clear mobile state. Escape must respect topmost overlay and critical notification lock. |
| NAV-R05 | Explicit TopNav Global Search: 0 matches -> empty List; exactly 1 -> eligible respective Detail; 2+ -> filtered List. Use accepted first-page totalCount, exactly one valid row ID, matching explicit intent, and a unique allowed Detail. Use existing GridId/API and page.open callback; do not add per-module search APIs. This supersedes the historical List-only decision. |
| NAV-R06 | Consume a matching search intent once. Scope to module/List, data context, account and session revision. Reject stale tags, duplicate responses, wrong page, malformed counts/IDs and disabled/hidden targets. Ordinary refresh, retry, history and combined custom search never arm auto-open. Preserve existing error and navigation guards. |
| NAV-R07 | Primary and Secondary strips each own independent overflow arrows (both left/right when that strip overflows); disable at boundaries. Arrow clicks scroll only their own viewport, never activate records/tabs. Reveal active tab on committed selection or layout change, not every manual scroll. Preserve child-only layouts, hidden/disabled tab semantics, localization and shared nested tab consumers. |
| NAV-R08 | Sidebar owns menu scroll; tab strip owns horizontal scroll; List grid owns body scroll; Detail owns its panel scroll; custom tab scrolling remains explicit. No blanket overflow changes. Preserve footer, print and page toolbar contracts. |
| NAV-R09 | Keep URL, Back/Forward, dirty Save/Discard/Cancel/failed Save, account isolation, notifications and current access checks intact. No reactivation of deferred open-record UX or permission module. |
| NAV-R10 | Before delivery, re-run module structure, BS usage, SQL manifest, relevant source/pure/hook and build tests, plus real browser interaction tests for all affected scenarios where executable. Verify 12 registered search targets, both scroll strips, responsive boundary, long menus, dirty guards, account and notification lock. Record blocked gates, not false passes, in Master_Runtime_Verification_Register.md; CSS fixtures are not React runtime acceptance. |

## Development workflow

Compare reference and current source, preserve compatible behavior, implement the smallest common fix, add a regression test, review the entire integration chain, re-run all affected checks, update rules and the living register. Any rule change must be explicitly reviewed. Keep existing theme, controls, API, SQL, account and authorization boundaries.

## Relevant test commands

From repository root: `node scripts/check-module-structure.mjs`, `node scripts/check-application-controls.mjs`, `node scripts/check-database-manifest.mjs`. From `client`: locked `npm ci`, `npm run typecheck`, `npm run build:library`, `npm run build`, `node --test tests/*.test.cjs packages/my-bs-controls/tests/*.test.cjs packages/my-bs-controls/scripts/test-phase3-functional.cjs`, `node tests/custom-tab-scroll.contract.cjs`. Execute authenticated browser scenarios documented in the Phase 4 plan and register; use fresh SQL Server 2019 compatibility 150 and SQL-only bootstrap. No migrations or PowerShell.

## UI regression correction — approved 2026-12-01

**NAV-R08 (reinforcement):** Authenticated application screen has one viewport budget. The document, application shell, workspace, heading and primary/secondary tab containers must not introduce a page-content vertical scrollbar or horizontal overflow. List child tab itself does not scroll; only the GridId records area may scroll as needed. For Detail and other form/content child tabs, the active child content panel is the sole page-content vertical scroll owner; for Documents/Notes or other custom tabs, preserve explicit content/grid ownership. Preserve independent sidebar menu scrolling, horizontal tab-strip overflow arrows, legitimate grid scrolling, overlay body scrolling, print and standalone/auth routes. Never hide overflowing content to satisfy a scrollbar check. Keep footer, last field, validation reveal and keyboard focus reachable.

**NAV-R11 — Viewport and heading geometry:** Use existing shared application/page-shell layout and theme tokens. Header offset must follow actual desktop/mobile chrome; do not double-count header/footer height. Heading and toolbar remain outside the content scroller. UI-20 Visual (owner-approved 2026-12-03) supersedes the earlier compact-heading rule: desktop >=1051px uses an 80px minimum, never fixed height; narrow/print uses automatic height. Preserve nested/localized headings and action overflow. Verify page scroll and geometry at supported viewport sizes/zoom before delivery. No module-specific correction for shared layout defects.


**NAV-R12 — Non-List content padding (approved):** Authenticated non-List child tabs (Detail and custom tabs, including Documents/Notes with list-layout internals) receive exactly `padding: 10px 0;` at the active shared content panel, once. Classify by registered leaf kind, not grid layout. List leaf stays flush. Existing panel classes, scroll ownership, internal section padding, footer reachability, sidebar and independent overlay scrolling remain unchanged. Do not duplicate an older outer content inset; scope to screen workspace and preserve print behavior.

**NAV-R13 — Global cross-workspace actions (UI-21):** The shared `AppServices.openPage` accepts an optional explicit destination workspace. Global actions such as the notification Bell must pass the registered destination workspace with parent/child IDs and optional record ID. Existing workspace-local calls omit the workspace and retain the active workspace. Use the existing navigation target validation, dirty-page guard, preload, canonical URL and account restrictions; never guess an unrelated workspace or bypass a rejected navigation. Close the popup only after accepted navigation.


**NAV-R14 — UI-20 visual consistency:** Follow `docs/architecture/UI20_Developer_Guide.md` for original light palette, shared heading separator, compact BS Global Search appearance and hidden-but-retained Form Layout & Size switch. Preserve NAV-R08/R12/R13 and existing routing, account preferences and search behavior.
