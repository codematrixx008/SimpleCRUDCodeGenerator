# Testing and stabilization — 2026-12-10

## Runtime prerequisite attempts
- Node v22.16.0, npm 10.9.2 and Chromium 144.0.7559.96 available. Global TypeScript 5.8.3 used for offline tests only.
- .NET SDK 8 installer endpoint `dot.net`: initial attempt + 2 retries; DNS failure or bounded DNS timeout. `dotnet build` and native fixtures: exit 127 (executable absent).
- SQL Server package endpoint `packages.microsoft.com`: initial attempt + 2 retries; DNS failure or timeout. No isolated database connection. No live database touched.
- `npm ci --include=dev`: three bounded 5-second attempts, all timed out. Incomplete dependencies discarded from source. Do not represent this as a full registry outage or as a successful install. Actual formatter test exit 1: missing formatter dependencies, both baseline and candidate.

## Actual results
| Test | Baseline | Candidate |
|---|---|---|
| Metadata incl. validation and SQL source rules | PASS (after removing incomplete npm install) | PASS |
| Designer incl. DGL/DRD/MDW/section identity | PASS | PASS |
| Generation committed selection + catalog/static scope | PASS | PASS |
| Generated Output source/contract checks | PASS | PASS |
| Project Generation source-level checks | PASS | PASS |
| Template-first registry/control-flow/static checks | N/A | PASS: 27 mains, 23 partials |
| Original sample TS/TSX parse | 16/16, 0 diagnostics (HF07 sample, not GCF regeneration) | Not a candidate test |
| Actual Prettier | BLOCKED, dependency missing | BLOCKED |
| Native C# build, Roslyn, Scriban | BLOCKED, missing SDK | BLOCKED |
| Actual generated intermediate/final syntax, semantic comparison, repeated render, manifest publication, live API/browser | Not run | Not run |

Offline passes are source/contract and fixture checks; not execution of C# generation. Initial offline runs that failed due to an incomplete dependency tree were rerun successfully with installed global TypeScript 5.8.3. Raw logs accompany the cumulative ZIP under `ReleaseDocs/Verification/TFA-V1/`.

## New test coverage prepared (not executed natively)
- `TemplateFirstChecks.cs`: builder indentation/newlines/exception scope/underflow/verbatim, partial registry parse, actual typed loop, deterministic partial, escaping and cancellation/guard tests.
- `Program.cs`: repeat raw render equality, intermediate C# syntax check, optional raw/final fixture capture; retains existing output/determinism/hash/manifest/path/security tests.
- `test-template-first.cjs`: inventory, registration and caller presence, fixed paths, directive structure, common Scriban renderer and packaging rule. It is not a real Scriban parser or C# compiler.

## Acceptance gate (not passed)
1. Install .NET 8, restore NuGet, `npm ci --include=dev`; run offline and native suites and app builds. Ensure partial files present in build output.
2. Capture actual identical GCF/TFA fixture input outputs and compare normalized C#/TS AST and SQL/literal values, artifact IDs/paths, source/hash integrity. Check raw indentation without formatter. Check generated source typecheck/host build separately.
3. Test isolated SQL-backed Single Page ordinary CRUD and Project-wide generation, multi-page same module, Department/Country/State/City/Employee, Phone/Address, all existing related/popup modes and unsaved-owner gates. Test add/edit/delete, omission/null, RowVersion and SQL default behavior, previous run recovery and no partial publication on invalid syntax. Do not run historical reset scripts or modify live database.
4. Only after all gates pass label a stable runtime accepted release. Remaining source extraction is described in phase report.


## R2 actual retest
Baseline and R1 ZIP CRC and complete manifest verification passed. SDK and SQL endpoint three attempts each (first DNS failure, later timeouts); npm first bounded attempt interrupted by outer command timeout, attempts 2 and 3 exit 137 after timeout/kill; dependencies incomplete. Native build exit 127, formatter test exit 1 missing dependency. Metadata, Designer, Generation, Output, Project and Template-First checks passed; Generation, Project and Template-First rerun after final repository extraction, all exit 0. Registry now 27 main templates and 30 partials. Added native assertions for empty hook sections, revision guard, exact raw SQL literal and reference argument conditions; not executed. No actual regeneration, final formatter result, native compilation, SQL or browser acceptance. R1 logs retained separately.
