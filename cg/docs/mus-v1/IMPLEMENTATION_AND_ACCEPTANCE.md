# MUS-V1 — Menu & User Experience Simplification

Baseline: SmartOffice_GUX_V1_Final_Updated_20261205.zip (CRC verified, all 2,837 manifest hashes matched). User approved the MUS-01–08 proposal. No new SQL contracts, packages, backend, templates or BaseProject edits.

## Implementation

- Main File menu: New Design, Open Saved Design, Save Draft, Final Save, Generate Project, Advanced (6 entries instead of 16).
- Advanced: Preview/Export Metadata JSON, Open Draft File, Import Schemas, Preview Grid Schema, Reset Local Document. Reset still calls existing confirmation. JSON preview is not described as a draft export.
- Five template-specific menu shortcuts consolidated into the existing full FreshModelPreviewDialog; R03–R07 templates remain. Unchanged outputs remain accessible via GUX filters. Autosave toggle retained in TopBar, hidden-tab toggle only in View menu (existing toolbar preserved).
- Shared Menu supports a single submenu level, existing compact density and semantic theme variables, icons, arrow/Home/End navigation, Enter, Escape, focus return, disabled items, click-outside dismissal and viewport clamping. No new dependencies.
- Existing Designer context menu offers generation on eligible committed root designs, grid inspection on List children, and generation for linked SectionList placements. Grid action passes clicked page/child IDs to existing revision and pending-save guards. Linked section preview resolves the independent component's committed catalog ID (SG01) instead of potentially selecting ambiguous SG01 artifacts from the host. Generate Project on the host still runs the host's full generation plan. Unsupported/missing designs and unsaved states remain guarded.
- Existing Modules/Pages actions, GUX review, undo/redo, draft and final-save handlers, and reset confirmation preserved.

## Acceptance evidence

22 executed scripts passed: 15 focused Node scripts (menu projection/handler references, targeted strict UI typecheck, designer source/document/layout, saved-page navigation/UI, DNE explorer, GUX review, fresh preview, diff, related section binding, planner, shared registration, Form TSX source), 4 Python source/integrity checks (BPO closeout/lifecycle, BaseProject relocation/line endings), and 3 Chromium suites (MUS, DNE, GUX). Initial three source assertions depended on old menu labels/wording; updated them to verify the new routes while retaining existing backend assertions. Historical list/detail/model oracle menu assertions also updated; their complete runs require the historical baseline archive, absent here. Their JS syntax checks passed. All TS/TSX files parsed with no syntax diagnostics.

MUS Chromium tests render real TopBar/Menu and menu projection with controlled callbacks, not a complete SQL-backed Designer session. Light/Dark 13px font and 26px row height, 10 action dispatches, Arrow keys, Home/End, Escape focus, disabled item skip, checkbox item and narrow viewport verified. A scroll/focus dismissal bug found by the browser test was fixed and retested. Existing DNE/GUX browser tests use mock API fixtures, no target writes. Full dependency-backed React/Vite build and live Windows/.NET/SQL validation remain open. Prior package's runtime limitations remain. No new ZIP requested; cumulative directory and exact delta checkpoint maintained.
