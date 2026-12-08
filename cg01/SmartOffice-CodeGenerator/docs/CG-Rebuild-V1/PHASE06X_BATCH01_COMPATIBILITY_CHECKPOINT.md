# Phase 06X — Batch 01 compatibility corrections, checkpoint 02

## Restored input and scope
Restored the verified Phase06 cumulative ZIP (7,162 entries) and overlaid the verified reverse-layout supplement (11 entries), because the mounted old working path contained only selected documents. Current working directory: `/mnt/data/batch01_work/SmartOffice-CodeGenerator`. AR02 reference and AC01 remain unchanged. Phase 07 cleanup is ON HOLD. No database or selected target writes; no production Apply activation.

## Fixture correction (actual source finding)
The earlier reverse fixture builder expected 21 values in `@extension` but `027_AppColumnMetadata.sql` declares 22. Thus four applicable AppColumnProperties rows had silently been omitted from the fixture. The builder now derives expected tuple length from the declared keys. Independent regression assertions require exact Department 83804/83807 EmptyValue JSON, all three Category options, Searchable, State 84104 and City 84204 NullableNumericOption and saved eager/local loading. AR02 source is not modified. Grid IDs, existing Page/Tab/Section/Column IDs, all 16 control placements remain as in the previous snapshot. Missing registered RowVersion is not assigned a fabricated ColumnId. These are offline fixtures, not DB migration payloads.

## Generic source corrections
- `FormSchemaMetadata.cs`: accept only the exact one-property `{ "EmptyValue": null }` validation extension for supported nullable text controls, reject unknown/malformed/duplicate settings. Explicit numeric option adapter requires registered `NullableNumericOption`, logical integer, SQL int, DRP/DDL, actual SourceKey, no competing static/choice source.
- `GenerationMetadataBuilder.cs` and `GenerationMetadata.cs`: preserve supported adapter identity separately from schema, leave unknown advanced settings blocked, expose nullable UI numeric ID while C# NOT NULL stays int. This follows AR02's existing `StateFormValues` / `CityFormValues` representation, which is inherited by their TS Entity types.
- `ReactTokenBuilder.cs`, `R04`, `R07`, `R09`: export the existing BS numeric option adapter only when requested by registered metadata; bind both create provider and edit binding; support partial create values (undefined -> empty string), initialize unselected numeric option to null. No new BS framework or module-specific generator. R03 derives widened form type/initial value via existing tokens. R05 uses the existing generic dropdown; no change to form geometry template.
- `BackendInputTokenBuilder.cs`: positive INT check for this adapter, existing NOT NULL/required rules remain. B05 dynamic membership blocker D010 retained. A form preview is not permission to write an unvalidated parent ID.
- `ReverseFixtureComparison.cs`: native assertions for supported/unsupported settings and adapter identity, output field order versus actual reference independently, actual hashes and adapter connectivity/write gate. Test runner is authored, not executed. The new Python batch orchestrator runs the actual existing native engine after build; creates only a new comparison directory outside the source tree, logs each module, aggregates 92 individual outputs if successful. It returns nonzero if SDK/build/generation missing or form order fails. SQL01/shared registration are not included in this individual-file comparison runner.

## Source-level comparison and remaining gaps
| Module | Source controls | Previously predicted placeholders (complete saved metadata) | Current expected eligibility | Still open |
|---|---:|---:|---:|---|
| Department | 5 | 2 | 5 | Explicit RowVersion registration; Category length absent in seed (DDL 30), defaults, server concurrency/validation parity |
| Country | 3 | 0 | 3 | ISO two-letter rule and uppercase normalization need approved reusable validation metadata; duplicate handling |
| State | 4 | 1 | 4 | Parent existence/active checks in transaction; scoped unique code; ManageActionKey and lockParent context; D010 write blocker |
| City | 4 | 1 | 4 | Same parent/scoped uniqueness/context review; saved eager/local vs authored lazy/server discrepancy; D010 write blocker |

Counts are source-level expectations, NOT actual generator output. No source module name condition was added to the production generation code. No FK relationship behavior inferred from SourceKey. Existing static/reference modules protected. Refer to `BATCH01_FORM_CONTROL_SOURCE_COMPARISON.csv` for the 16 rows, and the existing 92-path inventory for reference hashes only.

## Execution evidence
See `phase06x-batch01-checks.txt`. The actual AR02 numeric adapter was extracted from its original pure source and compiled in a strict TypeScript probe with manual R04 token shape; both create Partial and edit maps type-check and 12 conversion cases pass. Existing offline/static/mock regression checks passed. Native runner attempted, exits 2 because dotnet is not on PATH. SDK download attempt failed DNS resolution. Native generated files 0/92; no native build, live DB, browser or SQL verification. This checkpoint does not satisfy native Department acceptance or full Batch 01 acceptance. Existing historical failures remain outside these selected checks.

## Next local/native command
From the cumulative Code Generator root in a .NET 8 SDK environment with dependencies restorable:

```powershell
python scripts/build-ar02-reverse-fixtures.py
python scripts/test-ar02-reverse-fixtures.py
$out = Join-Path $env:TEMP ('SmartOffice-Batch01-' + [guid]::NewGuid())
python scripts/run-ar02-batch01-comparison.py --output $out
```

Inspect `summary.json`, `comparison.csv`, and per-module `generated/`, `reference/`, `comparison.json` and logs. Different hashes are expected; compare semantics, control order, geometry, request projections and backend validation. Resolve explicit metadata/contract gaps, then repeat the native comparison before isolated Designer Save/reload and runtime CRUD. Do not advance to Skill/Employee or remove legacy source before this batch gate is reviewed.
