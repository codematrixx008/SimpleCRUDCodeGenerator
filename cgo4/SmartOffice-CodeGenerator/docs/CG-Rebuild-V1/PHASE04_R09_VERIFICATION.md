# R09 verification — 2026-12-02

## Executed
- `node scripts/test-rebuild-r09.cjs`: four mock variants of actual new Hook template using manually supplied tokens (Department and Grade, each with/without revision). Binding, create/edit projections, false/zero/null, undefined exclusion, unchanged omission, read-only/hidden exclusion, missing revision, returned revision, API failure mapping, page actions, create routing and query ID skip. Not actual C# token rendering or React session execution.
- `python scripts/test-rebuild-phase03.py`: 19 Department reference paths, 28 TS/TSX syntax probes across two synthetic modules, held templates absent.
- `python scripts/test-rebuild-phase02.py`: 11 basic template shapes strict TypeScript with extracted target schema/API types and test-only dependency declarations.
- `python scripts/test-rebuild-r05.py`: 8 historical geometry fixtures, bounds/overlap and 3-of-8 probe; static current renderer guards.
- `node scripts/test-fresh-model-preview.cjs`: actual TS tree/diff logic, 19 paths, no apply/delete routes.
- `python docs/CG-Rebuild-V1/verify_static.py`: 19 token contracts, App-only reader SQL target allowlist and SQL properties connectivity.
- `node scripts/test-{designer-layout,designer-document,form-tsx,form-tsx-source,metadata,validation,column-properties,sql-column-properties}.cjs`: all pass.
- Two existing tests FAIL, unchanged from prior analysis: test-form-schema.cjs (TS2551 ChoiceGroup vs ChoiceGroupId); test-gmg-phase2-react-source.cjs (48 parse diagnostics from literal unprocessed Scriban conditions). Original scripts and relevant legacy code not changed. Raw logs in phase04-r09-checks.txt.

## T01–T38 acceptance matrix
“Mock” and “offline/static” mean partial evidence only; full acceptance remains subject to native and actual runtime gates.
| ID | Scenario | Evidence |
|---|---|---|
| T01 | Single section | Offline R05 historical fixture; native R09 pending |
| T02 | Multiple sections | Mock binding and R05 offline fixture |
| T03 | Move existing control | Native assertion added R03/R05/R07/R09/B02; not run |
| T04 | Nonstandard PK | Mock Grade and static two-module paths |
| T05 | Initial form state | Mock initial literal; native default parser test authored, not run |
| T06 | false | Mock pass |
| T07 | zero | Mock pass |
| T08 | explicit null / undefined | Mock pass |
| T09 | unchanged payload | Mock no network call; actual session pending |
| T10 | read-only/disabled | Mock read-only; native field assertions pending |
| T11 | hidden/unsupported | Mock projection; source gate; native placeholder assertion pending |
| T12 | registered RowVersion | Mock captured token; static R07 adapter; native pending |
| T13 | no RowVersion | Mock pass |
| T14 | missing revision | Mock no update call |
| T15 | accepted revision | Mock returned token; actual second save pending |
| T16 | failure | Mock field-error mapping; draft retention pending |
| T17 | pending page / navigation | Mock registration and create navigation; double-save/dirty runtime pending |
| T18 | cross-template coherence | Syntax probes and partial strict TS checks; native/full target build pending |
| T19 | second module | Mock Grade, two synthetic path/syntax probes |
| T20 | determinism | Native assertion authored, not run |
| T21 | coordinate-only change | Offline geometry; native R05 vs R09 equality assertion authored, not run |
| T22 | same-section reorder | Stable ID ordering source checked; native/runtime pending |
| T23 | placement/hidden change | Static eligibility and existing native fixtures; native/runtime pending |
| T24 | section rename/title | Source review; runtime pending |
| T25 | remote refetch conflict | Mock captured old token and conflict response; real session pending D031 |
| T26 | remote already equal | Source reveals framework short-circuit; unresolved D031 |
| T27 | edits during save | Real session not run |
| T28 | revision rebase | Source reviewed; real session not run |
| T29 | scope isolation | Real session not run |
| T30 | safe literal/default | Static guards, native literal fixture authored; unknown defaults review D030 |
| T31 | unresolved adapter | Static exclusion gate; actual target option bindings pending D029 |
| T32 | invalid/create record IDs | Mock pass |
| T33 | API integration | Mock create/update, source API review; live GET/POST/PATCH pending |
| T34 | catalog and comparison | 19 path/tree/diff checks pass; actual native comparator suite pending |
| T35 | R05 regression | Eight offline fixtures, bounds, serialization and Designer tests pass |
| T36 | legacy failure classification | Both failures reproduced, unchanged historical tests |
| T37 | App-only audit | Static transitive SQL target audit passes; native/live not run |
| T38 | actual target build/browser | Blocked by dependencies/SDK/live DB and backend hold |

Native .NET SDK not available (`command -v dotnet` yields no result). Real target NPM dependencies absent. No native C# compilation, Scriban rendering, live SQL/HTTP, full React build or browser execution claimed. Existing preview remains read-only and B05/B07 held; B08/B09 pending.
