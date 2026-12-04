# Phase 04 R05 verification — 2026-12-02

## Executed and passed
- `python scripts/test-rebuild-r05.py`: fresh source guards; 8 historical fixture geometry checks; independent bounds, overlap, 3-of-8 exact span and missing geometry probes. This does not execute the new C#.
- `python scripts/test-rebuild-phase03.py`: 18 unique AC01 Department output paths, two synthetic manual-token shapes, 26 TS/TSX syntax probes.
- `python scripts/test-rebuild-phase02.py`: 11 template shape probes, strict TypeScript with extracted API/schema types and test-only dependency declarations.
- `node scripts/test-fresh-model-preview.cjs`: tree (18 paths), split diff, read-only API wiring.
- `node scripts/test-designer-layout.cjs`, `test-designer-document.cjs`, `test-form-tsx.cjs` (8 historical independent fixture outputs), `test-form-tsx-source.cjs` (10 historical static guards), `test-metadata.cjs`, `test-validation.cjs`, `test-column-properties.cjs`, `test-sql-column-properties.cjs`: passed.

## Failure / pre-existing legacy test
`node scripts/test-form-schema.cjs`: TS2551 `ChoiceGroup` missing on `FormSchemaColumn`, suggested `ChoiceGroupId`, in `tests/legacy-phase08/model/generation/formSchemaFields.ts` lines 36 and 51. Test and named dependencies unchanged by R05 (SHA-256 compared against pre-R05 manifest). No modification to obsolete source.

## Native suite extended but not run
`dotnet build Server/CodeGenerator.Api.csproj`
`dotnet run --project tests/CodeGenerator.Rebuild.Phase01 -- --fixture Server`
Tests authored: two generic modules, 12 tracks, 8 tracks, distinct 4/3 inner grids, 3-of-8, moved control, RowSpan, overlap, missing geometry, visible readonly/disabled/hidden fields, R03/R04/R05/B03 alignment, unsupported placeholder, deterministic output and B02 unchanged, staging/compare (18 files). SDK unavailable. No actual Scriban output, live SQL/HTTP, complete React build or browser render asserted. The read-only preview remains non-applicable. No R09/B08/B09 or B05/B07 implementation. No new ZIP.
