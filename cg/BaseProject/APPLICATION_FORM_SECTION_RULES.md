AR-03 (2026-12-04): Follow `docs/architecture/AR03_Developer_Guide.md` (AR03-R01–R12). TSX controls layout; use grouped nested BS columns and direct section IDs, retain established row-major exceptions and full-width fields. No React visual metadata replica or app layoutId lookup. SQL metadata unchanged; PM-01 implementation remains separate. Prior field-selector implementation instructions are historical; visual/focus contracts remain mandatory.

# Mandatory application forms and sections rules

These rules supplement `AGENTS.md`, `APPLICATION_NAVIGATION_RULES.md` and `client/packages/my-bs-controls/BS_CONTROL_RULES.md`. They apply to all existing and new module forms, sections, embedded CRUD and custom search. Follow Department, Employee and Phone reference patterns. Do not restore legacy wrappers or replace working shared components wholesale.

| ID | Mandatory contract |
|---|---|
| FS-01 | Use existing BsModuleDetailPage, BsFieldScope, BsPageColumns/BsPageColumn and BsSectionForm with page-owned typed draft, schema and Save/Cancel. Keep primary lists direct GridId grids. Preserve section metadata and IDs. |
| FS-02 | Page grid uses 12 tracks; a column defaults to 12. Use responsive columns, direct fields and bodyClassName/bodyStyle; no redundant per-field spans. Two columns only when adequate width exists. |
| FS-03 | Preserve original palette, typography, semantic tokens and Phase 2 density; explicit horizontal label widths must override compact module defaults, not intentional vertical fields. Do not force a single-line height on textarea, multi-select, upload or rich text. |
| FS-04 | Employee outer XL columns remain. Use actual section width for nested layout. Long values and action-bearing controls need adequate usable width; preserve DOM/tab order and the approved Employee-specific pairing below. Wrap localized labels rather than clipping them. |
| FS-05 | Existing `keepMounted` is true by default. Collapsible editable sections should retain it; no additional draft cache. Initial closed sections still lazy-mount, then remain mounted. Do not use `keepMounted={false}` for editable drafts without explicit lifecycle approval. Keep SectionActiveContext and controlled collapse behavior. |
| FS-06 | Reveal mounted invalid fields through existing section toggles, outer before inner. Honor disabled/controlled sections, conditional visibility, current record/revision and form ownership; never search another form by field name. For never-mounted fields, use an explicit owner reveal callback where needed. Do not change tabs or unhide conditional fields implicitly. |
| FS-07 | Form titles may wrap, actions stay separate from collapse toggle; preserve explicit header/inside/outside/none toolbar placement. Section-local Save/Cancel stays inside section body, horizontal where space permits; do not add duplicate persistence actions or change section-grid CRUD permissions. |
| FS-08 | Use common modal and embedded editors. Custom search authored forms stay in `search/`; use actual dialog width for layout, scroll body independently, retain footer actions, GridId filter payload and Phase 4 TopNav 0/1/many behavior. |
| FS-09 | Preserve validation, conditional and read-only state, account/record isolation, dirty drafts, save/discard/reset and failed-save semantics. Hidden fields must remain visually hidden even if wrapper CSS uses grid. |
| FS-10 | Detail content owns detail scrolling, GridId owns list scrolling, custom tabs opt in independently (Documents/Notes). Do not globally change overflow or override related grids/print behavior. |
| FS-11 | Preserve App Logs two-section read-only detail, Notification policy/critical lock and all authorization restrictions. No new permission module, SQL changes, or dependency changes for visual fixes. |
| FS-12 | Re-audit every form and module after each correction, with real runtime checks for collapse/reopen, focus, save/cancel, custom search, responsive/localized UI and scrolling. Source checks and static DOM/CSS fixtures are not authenticated React acceptance. Record blocked checks honestly in the master register. |

## UI regression correction — approved 2026-12-01

**FS-10 (reinforcement):** Follow NAV-R08/NAV-R11 single content-scroll ownership, including custom tabs. Preserve responsive form columns, collapse keepMounted, validation reveal, nested section grids, and independent modal body scroll. Do not create separate page-height scroll containers for individual detail form columns unless separately authorized.

**FS-13 — Compound field geometry:** A field's visible editable element fills its allotted control area subject to explicit developer width. Date, Time, DateTime and each Date Range endpoint use a unified border/affix frame; reserve space for visible clear/picker/action affordances without overlap. Use existing size, layout, variant and theme contracts; do not stretch textareas, multi-value or other intentionally content-driven controls to a fixed single-line size. Follow BS-10 for action and focus styling.


## FS-14 — Approved Employee field placement (2026-12-01)

Preserve Employee outer XL columns and existing section positions. Numeric Values stays in the right-side column after Postal Addresses and before Employee Files (on create, after Geography when owner grids are absent). Only the fields within the section are rearranged. Within Employee Details, Employment and Numeric Values use the following row-major order with direct fields, two columns when the section is at least 460px wide, one column below that width. Explicit full-width rows span both columns; no redundant individual page-column wrappers. Preserve native hidden states, responsive/localized labels, validation, callbacks, schema, conditional Employee ID visibility and explicit account label/layout preferences. Horizontal Label | Control is the approved layout; inherit the existing account label width rather than introducing a new fixed width. Full-width rows retain the same horizontal label contract. Active and Remote Work Allowed use the existing labeled field wrapper.

| Section | Left field | Right field |
|---|---|---|
| Employee Details | Employee ID (existing record only) | Employee Code * |
| Employee Details | Employee Name * (full width) | — |
| Employee Details | Email * | Phone |
| Employee Details | Website | Active |
| Employee Details | Description (full width) | — |
| Employee Details | Birth Date | Age |
| Employee Details | Consent Status | Work Start Time |
| Employee Details | Meeting Local At | Meeting Timezone (existing conditional requirement) |
| Employment | Employment Status * | Remote Work Allowed |
| Employment | Employment Type | Source |
| Employment | Department | Manager |
| Employment | Gender | Custom Label |
| Employment | Preferred Contact Methods (full width) | — |
| Numeric Values | Large Reference No | Approximate Measurement |
| Numeric Values | Salary Amount * | Salary Currency * |
| Numeric Values | Quantity * | Growth Percent * |

On new records Employee ID remains absent; Employee Code is the first field, with no fabricated ID. All other sections are unchanged.


**FS-15 — Child-tab inset:** Follow NAV-R12: non-List active child content receives `padding: 10px 0;` once at the common panel. List remains flush. Preserve each section’s internal padding and all existing scroll ownership.

**FS-16 — Full-width horizontal label alignment (UI-18):** In a paired equal-column section, a field spanning both columns must retain the same label width and control start as an ordinary first-column field. Only the control extends to the right edge. Derive the wide label from `(available row width - actual column gap) / 2 × effective label ratio`, using the existing responsive theme ratio or explicit account label-column preference. Shared `.app-section-fields` provides `--app-paired-wide-label-width`; set `--app-field-label-width` on the spanning field only while two columns are active, and use the same `--app-paired-column-gap` for layout and calculation. Do not introduce fixed pixel label widths, change label layout, or apply the correction to unrelated single-column sections. Preserve explicit vertical layout and narrow single-column stacking. Employee Name, Description and Preferred Contact Methods use this rule; all approved field/section positions remain unchanged. Recheck actual label/control edges for Existing and 2/12–6/12 preferences, responsive widths and vertical layout before delivery. Future mixed-width horizontal forms must follow this contract.


**FS-17 — UI-20 approved detail geometry (2026-12-03):** Follow `docs/architecture/UI20_Developer_Guide.md`. Application Detail horizontal section gap 5px, paired form gap 5px, desktop base horizontal label ratio 37%, current responsive and account overrides retained. Default single-line control 25px, normal 28px row pitch (25px + 3px gap); tall content grows. Preserve FS-14/15/16, equal columns and field placement, 4px label gap, section and modal density exceptions, shared scrollbar ownership. Form Layout & Size stays hidden by developer switch, never removed. No old business data, module-specific override or copied component.


## UI-21 — Create/Edit layout consistency (approved)

- **CV-R01:** Create and Edit use the same form structure.
- **CV-R02:** Maintain section order, column placement and field order.
- **CV-R03:** Unsaved owner is an availability condition, not a visibility condition.
- **CV-R04:** Related sections visible but disabled until a persisted owner exists.
- **CV-R05:** System-generated IDs in the approved form are always visible and read-only; do not invent new editable fields.
- **CV-R06:** Existing audit fields retain their position; blank presentation values before Save.
- **CV-R07:** Unavailable sections must not mount owner-dependent loaders, editors, mutation, export or distinct-value ports.
- **CV-R08:** Existing successful Save navigation makes eligible sections available using a valid persisted owner; failed Save keeps them disabled.
- **CV-R09:** Preserve permission, feature configuration and business-specific visibility; never use this rule to expose protected content.
- **CV-R10:** Reuse BS Controls, shared section mechanism, registered GridId columns and toolbar actions.
- **CV-R11:** Never use dummy IDs, draft owners, unscoped query mode or temporary database records for this purpose.
- **CV-R12:** Preserve UI-20 spacing, theme, account overrides, responsive layout, and single active Detail scroller.

See `docs/architecture/UI21_Developer_Guide.md`. Supersedes the conditional Employee ID rendering only. Other business-specific visibility changes require approval.

## UI-21B approved extensions (A01–A06)
Apply existing CV-R01–CV-R12 to Phone/Address readonly ID, stable Address owner header, User Create/Read geometry without workflow merging, Group 1007 unavailable grid, feature-gated disabled translations, stable Document regions with unbound disabled upload. See `docs/architecture/UI21B_Developer_Guide.md`. Actual owner-dependent requests require confirmed matching persisted ID; no dummy data. Loading, errors, authorization and feature gating retained.

## FS-18 — Compact wide labels and unavailable owner text (UI-22)
Use the shared compact-wide section opt-in for intended horizontal full-width rows (Employee Geography). UI-22R applies the existing paired label ratio/gap formula to actual direct and wrapped BS lookup fields at every horizontal section width; explicit vertical and unrelated sections retain existing behavior. Unavailable owner grids render the prerequisite once through `emptyText`; name the non-inert status wrapper via `aria-label` and do not render a separate duplicate text node. Keep existing inert interaction guards and genuine metadata-error status. Share `.sr-only` through both public style entry paths for other visually hidden text. Retain account preferences, owner/authorization and all layout/scroll rules. See `docs/architecture/UI22R_Developer_Guide.md`.


## DT-01 — Date/time caption standard
Follow DT-R01–DT-R10 in `docs/architecture/DT01_Developer_Guide.md` (repository-root path). Use simple localized captions for preference-formatted instants, preserve explicit raw UTC labels, use existing formatters and numeric GridId catalog keys, retain value kinds and business semantics, and require approval for metadata or other formatting changes.
