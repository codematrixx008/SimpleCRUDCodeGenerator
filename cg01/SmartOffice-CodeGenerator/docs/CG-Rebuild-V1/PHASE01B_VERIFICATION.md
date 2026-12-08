# Phase 01B verification — source implementation, runtime acceptance pending

## Executed
- Extracted exactly `SmartOffice_CodeGenerator_CG-Rebuild-V1_Phase01_AppColumnsSqlProperties_20261202.zip`; no older source restore.
- `scripts/test-fresh-model-preview.cjs`: dependency-free production TypeScript tree/diff functions compiled with strict settings, tests passed for hierarchy, New file diff, changed-line pairing, CRLF and bounded fallback; TSX syntax transpile and source connectivity checks passed. Both Department relative paths exist in embedded AC01.
- `docs/CG-Rebuild-V1/verify_static.py`: App-only metadata call path, template mapping and output path contract, staging compile exclusion, prior eight SQL properties mapping, manual-token TS template shape passed.
- `scripts/test-generation-diff.cjs`: passed.
- `scripts/test-sql-column-properties.cjs`: passed (offline metadata and TSX field-event probes).
- Cumulative ZIP CRC and SHA-256 comparison against the exact input archive (see PHASE01B_CHANGE_MANIFEST.json). No files deleted. All embedded Base source packs unchanged.

Executed console output is in `phase01b-checks.txt`.

## Not executed / limitations
- No .NET SDK in this runtime. Native server build, actual Scriban generation and native comparator tests remain unexecuted. Native fixture is provided and now compares actual rendered files against a disposable target including New/Modified/Unchanged (BOM/CRLF), unrelated-file preservation and missing-file non-creation.
- Full React build/typecheck and browser rendering not performed: React/npm dependencies not installed and offline cache unavailable. TSX transpilation is not equivalent to full typechecking or a browser test. No screenshot is claimed.
- No live SQL database or local HTTP session available; migration, committed Department metadata, native generation and visual comparison of actual generated vs real source pending. Department paths are verified, not content parity. Actual metadata may require explicit Parent Tab and approved SQL properties. The fresh templates are still partial previews; Apply disabled. Current baseline may be different from the user's real repo. Use the isolated target instructions in PHASE01B_USER_GUIDE.md.
- Other legacy artifact menus/endpoints and historical Base packs retained pending single production cutover. No new SQL metadata fields, new SQL generation, business-table changes or actual target writes. Staging run folders persist until manually cleaned; automatic retention deferred.
