# Phase 06X — Batch 01 reverse-engineering checkpoint

## Scope and sequencing
Legacy cleanup (Phase 07) is ON HOLD. Owner requested reverse-engineer existing forms into actual registered metadata before comparing outputs and implementing generic fixes. Department, Country, State, City are Batch 01; Skill then Employee follow. No specialized popup, related-grid or Relationship Designer expansion.

## Evidence
AR02 source: `Server/Templates/SmartOffice/Reference/HRMS-AR02/files`. `009_ApplicationHierarchy.sql` has Page, flat List/Detail Tab and Section rows for all four. All four section rows lack RowNo/ColumnNo/RowSpan/ColSpan; no direct Control seed tuples beneath those sections across all SeedData SQL. `AppLayoutProperties` is a Code Generator metadata extension (migration 58), not an AR02 layout seed. The existing `tests/fixtures/form-tsx` files are form-only synthetic examples (PageID=1, no list grid); retained unchanged, not reused as a committed snapshot. A live SQL database may contain newer user-saved placements; no live DB was accessible or queried.

| Module | Page/parent Tab | List/Detail | TableId | GridId | SectionId | Existing section LayoutId | Control order |
|---|---:|---|---:|---:|---:|---:|---|
| Department | 1100 | 1101/1102 | 8380 | 1011 | 110201 | 930010 | code, name, cityName, category, isActive |
| Country | 1700 | 1701/1702 | 8400 | 1013 | 170201 | 930017 | isoCode, name, isActive |
| State | 1800 | 1801/1802 | 8410 | 1014 | 180201 | 930018 | code, name, countryId, isActive |
| City | 1900 | 1901/1902 | 8420 | 1015 | 190201 | 930019 | code, name, stateId, isActive |

`build-ar02-reverse-fixtures.py` extracts literal source metadata from 005, 007, 009, 027 seeds; cross-checks actual form TSX and schema ColumnId/control type; preserves existing page, child tab, section, grid, source and column IDs. Parent Tab IDs follow reference `ids.ts`; parent layout and control LayoutIDs are new fixture-only numbers. Reparents existing List/Detail mappings under a proposed explicit Parent Tab. The geometry uses 12 tracks and half-width section (reference `xl={6}`), independent 6-track section, one full-width control per row, auto-height. This is a faithful desktop width/order model, not proof of responsive visual equivalence. Existing 8-track test fixtures remain. SQL property values are *proposed offline registrations* based on authored table DDL, never catalog discovery at generation time. Department RowVersion physically exists but no registered ColumnId was found; not invented. No live import, migration, revision or Apply is implied. Grid columns are seed-derived; verify against actual destination metadata before committing.

## Snapshot contract and test runner
`tests/fixtures/ar02-reverse/{departments,countries,states,cities}.json` matches `AppGenerationSnapshot` (`Layout.Document`, `Layout.Columns`, `Table`). `reverse-evidence.json` records SHA-256 of source files, control mapping and missing SQL columns. `reference-output-inventory.csv` records all 92 AR02 reference files and hashes. These are test inputs, not production DB revisions or import payloads. Do not post these directly to Designer Final Save or run SQL01 against existing AR02 seed rows: parent/section geometry differs and SQL01 is insert-or-verify, not a migration.

`ReverseFixtureComparison.cs` is a test-only runner: deserializes a snapshot; invokes the existing `GenerationMetadataBuilder.Build` and `ModuleCodeGenerator.RenderAsync`; only after rendering reads the AR02 reference. It writes each set to a new external comparison directory, plus `comparison.json` with exact hashes, status, missing controls, review notes. No new generation engine, no target mutation or DB writes. Run from Code Generator root in an environment with .NET 8 SDK and restored dependencies:

```powershell
python scripts/build-ar02-reverse-fixtures.py
python scripts/test-ar02-reverse-fixtures.py
foreach ($module in @('departments','countries','states','cities')) {
  $out = Join-Path $env:TEMP ('SmartOffice-reverse-' + $module + '-' + [guid]::NewGuid())
  dotnet run --project tests/CodeGenerator.Rebuild.Phase01 -- --reverse-fixture Server "tests/fixtures/ar02-reverse/$module.json" $out
  if ($LASTEXITCODE -ne 0) { throw "Native generation failed: $module" }
}
```

## First comparison: known source-level gaps (before generator correction)
- Department: 5 source controls match the fixture. `cityName` and `category` have `ValidationSettingsJson={"EmptyValue":null}`. Current fresh builder's D029 guard omits any non-null validation settings, although SQL-nullable text schema can already emit EmptyValue. This predicts placeholders for two fields, not an executed render. Explicit metadata registration for RowVersion is required before generated writes can be trusted. Never assume ID or suppress concurrency.
- Country: all 3 controls mapped. Authored schema has ISO two-letter pattern; WriteRules normalizes uppercase. Not covered by generic Length=2 alone. Need explicit reusable validation/normalization metadata, no entity-name condition.
- State: all 4 controls mapped; saved nullable numeric adapter for `countryId` currently rejected by fresh binding gate. AR02 uses field adapter export in R04, edit binding in R09 and create provider in R07. `lockParent` is a reference context behavior absent from normal generated detail form. `ManageActionKey` in authored schema is not the same as generic ActionKey; inspect reviewed lookup registration separately. AR02 validates allowed parent inside transaction; do not infer parent validation from SourceKey alone.
- City: all 4 controls mapped; same numeric adapter and lockParent gaps. Actual City standard detail has only StateId, not a Country/State cascade. Seed metadata says eager/local, actual schema says lazy/server. Preserve discrepancy in fixture; reconcile with approved committed metadata, not silently copy current TSX. Parent validation and scoped unique code behavior must be reviewed.
- Generated wrapper CSS, section metadata lookup, responsiveness, schema order, defaults, translations and page context must be compared semantically, not just by bytes. A different file hash is not automatically a bug.

## Acceptance sequence
1. Reconstructed layout snapshots reviewed (current checkpoint); all 16 identity/order matches and 92 reference paths verified offline.
2. Execute native runner and capture actual outputs before corrections. Compare R05 controls/layout, R04 schema and R09 binding; then all 23 files for each module. No mocked output reported as native.
3. Fix shared generic gaps in batches: supported null-empty validation, explicit numeric option adapter, approved validation/normalization and parent/lookup contracts. Record unsupported context behavior; no module-specific generator or new Relationship Designer.
4. For live Designer testing, read existing common DB metadata first, verify original keys and revisions; use existing Designer Save/ID allocation (or reviewed migration) to complete only missing placements and normalize parent hierarchy in isolated DB. Apply migration 58/59/61 only with reviewed prerequisites. Do not overwrite saved user layout or use fixture IDs blindly. Verify save/reload and then generate from committed DB; SQL01 is not a layout upgrade mechanism.
5. Department/Country/State/City consolidated target build + browser + SQL CRUD; compare layout at desktop and narrow widths, test validation and parent handling, then dependency-safe Apply/rollback in disposable target. Proceed Skill then Employee only after appropriate checkpoint. Cleanup stays ON HOLD until approved.

## Verification and limitations
Python extraction and independent fixture checks executed; deterministic JSON re-run hash comparison passed. R05 geometry regression, Phase03 manual-token syntax checks and Phase06 TypeScript/static guards passed. SDK absent (`command -v dotnet`); native runner authored, not built/run; no fresh TSX or other actual candidate comparison exists yet. No live database or browser verification. Production engine, AR02 and AC01 references remain unchanged; only test harness, offline fixtures, scripts and docs added/extended. No full project ZIP generated in this turn.
