# Phase 04 — B08/B09 verification

**Source implemented; offline acceptance only.** 21/23 catalog entries. Both B05/B07 are still held. No target apply, no ZIP, no database change. R09 archive CRC and every member SHA-256 matched cumulative working source before implementation.

## Executed checks

| Test | Result | Evidence / boundary |
|---|---|---|
| test-rebuild-backend-input.py | PASS | Actual source guards plus an independent Python acceptance oracle; NOT actual generated C# execution |
| verify_static.py | PASS | 21 templates, all tokens, App-only reader call path and SQL allowlist, SQL property wiring; TS manual token shape |
| test-rebuild-phase03.py | PASS | 21 unique reference paths; manual-token syntax for 28 React TS/TSX outputs in two synthetic modules |
| test-rebuild-r05.py | PASS | Independent geometry checks on 8 historical fixtures, exact spans and overlap guards |
| test-fresh-model-preview.cjs | PASS | Compiled actual TS tree/diff functions; 21-file reference tree, read-only source wiring; not browser |
| test-rebuild-r09.cjs | PASS | Four manual-token/mock hook variants; not actual React session |
| test-designer-layout.cjs | PASS | Offline Designer layout serialization |
| test-designer-document.cjs | PASS | Offline committed document roundtrip |
| test-metadata.cjs | PASS | Metadata regression |
| test-validation.cjs | PASS | Validation metadata regression |
| test-column-properties.cjs | PASS | Column metadata and draft handling |
| test-sql-column-properties.cjs | PASS | SQL properties and offline editor events |
| test-form-tsx.cjs | PASS | Eight historical form fixtures |
| test-form-tsx-source.cjs | PASS | Historical form source guards |

Full output: `phase04-backend-input-checks.txt`. All 14 selected commands exited 0. Historical D028 and D032 failures from R09 remain open and were not rerun or modified in this batch.

## Native acceptance — authored, not executed

Run from Code Generator root with .NET 8 SDK and restored packages:

```
dotnet run --project tests/CodeGenerator.Rebuild.Phase01/CodeGenerator.Rebuild.Phase01.csproj -- --fixture Server
```

`Program.cs` updates native catalog counts and actual C# compilation dependencies to include B08/B09. `BackendInputChecks.cs` compiles the actual generated B02/B03/B08/B09 using Roslyn and real unchanged AC01 shared inputs/reader/validation contracts and invokes the compiled fixture. Four variants (registered/no revision; known literal/unreviewed server default). Assertions cover nullable short, false/zero/null, missing, immutable current values, strict object/token/duplicate/casing/unknown keys, required, length, range, static membership, overflow, explicit revision wire, and omission of nonliteral defaults. Native fixtures and semantic compilation are unexecuted; source inspection is not a substitute. Decimal bounds and conditional phone/rich-text runtime tests need additional native fixture coverage.

No .NET SDK or live SQL DB is available here. Actual C# and Scriban execution, target build, real controller/service precedence, real browser/session, B05/B07 integration and live CRUD remain pending. No production compatibility or apply readiness claimed. D034–D037 specify limitations and policy choices.
