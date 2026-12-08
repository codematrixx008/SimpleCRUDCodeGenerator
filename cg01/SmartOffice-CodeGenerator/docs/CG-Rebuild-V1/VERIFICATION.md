# Phase 01 + AppColumns SQL metadata — verification

## Executed
- Prior corrected Phase 01 archive extracted; source modifications scoped to AppColumns metadata editor, model/read/write validation, fresh normalized generation model, tests/docs and the manual migration.
- `test-metadata.cjs`, `test-validation.cjs`, `test-column-properties.cjs` passed with globally installed TypeScript.
- `test-sql-column-properties.cjs`: passed strict compilation of dependency-free TS metadata modules; explicit false/zero/null, original/value, legacy draft hydration and JSON payload; actual editor TSX transpile and eight field-event callback probes using mock JSX runtime; existing Save path source check. No React DOM or HTTP execution.
- `verify_static.py`: template path/token checks, XML and compile exclusion, app-only generation call path including metadata validator, TS model template probe (manual tokens, not actual Scriban), all eight fields across migration/read/write/model/editor/normalized model.
- ZIP CRC and source SHA-256 comparison recorded in SOURCE_CHANGE_MANIFEST.json. See static-checks.txt for executed output.

## Pending / limitations
- No .NET SDK; native server build, native C#/Scriban fixture and generated C# compilation not executed. Fixture expanded to exercise declared SQL nullability, default retention, computed/RowVersion protection and invalid nullable PK.
- No SQL connection: migration not executed, no HTTP persistence/read-back, no live database or browser tests.
- Full React build unavailable: npm offline cache lacks dependencies. TSX syntax/field events and dependency-free TS compilation are not a full React typecheck or browser test.
- Schema extension is additive but required before updated API startup. Existing SQL metadata values not backfilled. SQL output, validation of executable expressions, complete write contracts, advanced SQL metadata, concurrency, 21 remaining templates, integration and cutover remain pending.
- Existing legacy registration and Designer eligibility catalog checks preserved; no sys catalog/business-table discovery in fresh generation path. No Real SmartOffice target modifications.
