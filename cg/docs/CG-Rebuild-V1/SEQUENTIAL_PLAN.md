# Sequential plan

| ID | Action | Current source state | Acceptance / next gate |
|---|---|---|---|
| S01 | Freeze original ZIP and preserve Designer, API, persistence, workspace | Done (read-only baseline, working copy) | Compare original source bytes |
| S02 | Read via fresh `GenerationMetadataReader.ReadAsync(PageId)` | Implemented | Run live read on isolated DB |
| S03 | Build single normalized model from snapshot, validate hierarchy/registered logical fields | Implemented for narrow scalar model slice | Native fixture and live DB checks |
| S04 | Build backend/React dynamic fragments | Implemented for B02/R03 | Run fixture; validate actual wire contracts |
| S05 | Strict Scriban renderer + centralized catalog | Implemented | Native template render and unknown token test |
| S06 | B02 Models.sbn and R03 Model.sbn | Source implemented (2/23) | Native generation + target-compatible source review |
| S07 | Staging writer, generated manifest and path isolation | Implemented | Fixture file bytes/negative checks |
| S08 | Add developer-only fixture and DB preview command | Implemented | Execute on .NET 8 SDK |
| M01 | Approved AppColumns SQL properties: manual migration, editor/API, normalized generation model | Source implemented | Apply migration, edit and reload metadata; native fixture |
| 01B | Fresh selected-workspace comparison, split tree and side-by-side diff | Source implemented; offline tests passed | See PHASE01B_PLAN.md; native/live pending |
| S09 | Remaining P1 templates: R01/R04/R10/R11/R13/R14 and B03/B04/B06 | Source implemented (9; cumulative 11); offline checks passed | Native rendering/compilation and live verification pending |
| S10 | P2 templates: R02/R06/R07/R08/R12 and B01/B05/B07 | 6 source implemented (cumulative 17); B05/B07 ON HOLD | Await user-supplied revised real project for held templates; preview only |
| S11A | P3: R05 Detail Form | Source implemented (cumulative 18); offline checks passed | Native fixture, browser layout and live readback pending |
| S11B | P3: R09 Detail Hook | Source implemented (cumulative 19); mock and offline checks passed | Native fixture, actual React session/refetch, API/browser gates pending |
| S11C | P3: B08/B09 | Source implemented (cumulative 21); focused offline tests | Native reader/rules fixture and evolving held service contracts; no apply |
| S12 | Applicable SQL, shared registration (menu, DI, GridId, metadata and i18n) | Pending | Explicit source ownership; no automatic SQL |
| S13 | Existing workspace preview/apply adapter and Final Save trigger | Pending | Selected changes, backup, restore; no incomplete apply |
| S14 | Single production cutover, retire old routes and archive historical packs | Pending | Confirm one authoritative real Base; dependency audit |
| S15 | Integrated verification on new standard module and regeneration | Pending | Native builds, SQL, browser, rollback, preserve existing modules |

The preview is a development/test entry point only, not a parallel production API. Phase 01B replaces the Generate Project dialog with fresh read-only preview; other legacy entry points remain until cutover. On cutover, do not leave two production generation options. Keep original ZIP as rollback reference. No frequent interim ZIPs unless requested; test related batches and perform full regression at integration gate.

## Scope locks
- React Designer layout and database layout Save/Load unchanged. Approved AppColumns editor and metadata persistence extension are in scope. Common database and explicit Parent Tab required.
- Static framework and static modules direct source copy at Base initialization only; no specialized Phone/Address/Employee generators in fresh standard catalog.
- Metadata exclusively from application-owned tables. No SQL system catalog or physical discovery. Log missing SQL/technical properties for approval; no inferred DDL, defaults, concurrency or write authorization; explicit registered RowVersion used in preview PATCH. Do not invent metadata tables or module-specific registrations.
- Final Save must eventually trigger generation based on committed metadata, but Phase 01 preview is separate and does not alter Save.
- Existing workspace manager remains responsible for selection/backup/rollback. Do not overwrite static Department.

## Revised post-Phase04 sequence
| Stage | Current disposition | Next gate |
|---|---|---|
| 05A | Source implemented: AC01 shared preview subset; offline checks passed; native pending | Owner uploads updated Real Project; reconcile target contract, menu/router/grid/DI/locales/audits and all 21 templates |
| Baseline replacement | Not started; retain immutable AC01 | Verify supplied latest project, exact inventory/hash and framework/static module ownership; replace reference only after review, not the user's working repository |
| B05/B07 | ON HOLD | Review revised Repository and Service contracts, B01/B03/B04/B06/B08/B09 compatibility, then implement |
| 05A completion gates | DI, translations/policies, full structural collision and ownership review open | Review revised baseline, execute native composer + React/DI builds |
| 05B | Pending | App-only SQL generation audit and implementation; never execute scripts automatically |
| 06–08 | Pending | Apply/backup/rollback, old engine retirement and integrated regression |

## AR02 compatibility gate (latest sequence)
Before B05/B07 and Phase 05B, complete AR03–AR08 from AR02_BASELINE_INTAKE_AND_COMPATIBILITY_AUDIT.md. AR01–AR02 intake and source impact audit done. Preserve pinned AC01; AR02 is authoritative reference, not active bootstrap yet.

## AR02 implementation checkpoint (supersedes intake sequence)
| Step | Source state | Acceptance still needed |
|---|---|---|
| AR03 | Distinct AR02 target contract and exact-copy initialization plan; default New = AR02; AC01 preserved | Native skeleton copy, UI setup, database composition and missing tooling review |
| AR04 | B01/B04/B06 aligned to service-only controller and token-only transaction | Native compile |
| AR05 | B02/B03/B08/B09 reviewed through unchanged owner helper contracts and offline regressions | Actual DTO/validation/error precedence and SQL tests |
| AR06 | 14 React paths and reference compatibility probes rerun | Native generated semantic target build, actual session and browser |
| AR07 | Shared composer uses AR02; new DI preview dependency/readiness gate; missing owner script review | Native composer, DI, architecture smoke and ownership |
| AR08 | 15 focused generator checks and 40 AR02 source contract tests passed | Actual C#/Scriban and live DB/browser blocked |
| AR09A/B | B05/B07 implemented as standard preview sources; metadata blockers explicit | Actual generated SQL CRUD, error and concurrency tests |
| AR10 | DI candidate composition integrated; no production apply | Native registration + dependency and permission approval |
| 05B | Not started | App-only SQL DDL/stored procedure audit; no automatic execution |
| 06–08 | Pending | Apply/backup/rollback, single-engine cleanup, end-to-end acceptance |

## Phase 05B latest checkpoint (supersedes earlier SQL DDL plan)
SQL01 committed metadata review artifact source implemented. Existing business table/columns and common Grid procedures reused. Final Save owns common database; no automatic SQL. Additive separate-database export, exact replay and fail-on-divergence only. Canonical setup/DDL, specialized grid/dropdown/lookup integrations and explicit metadata upgrade held for future review. Native renderer/parser/live SQL acceptance pending. Next Phase 06 Apply/Backup/Rollback design; exclude SQL01 execution and require ownership/staleness/native gates before business Apply. See PHASE05B_SQL_METADATA_LEGACY_AUDIT_AND_IMPLEMENTATION.md.

## Phase 06 latest checkpoint
P01–P25 source integration and P26 offline checks completed with documented limitations. P27–P31 native/runtime/production acceptance remain open. Existing legacy writer infrastructure reused. See PHASE06_IMPLEMENTATION.md and PHASE06_VERIFICATION.md. Next Phase 07 single-engine cleanup only with protection of reusable workspace lifecycle and legacy capabilities; Phase 08 native regression remains required.

## Phase 06X — Multi-module compatibility (supersedes Phase 07 next)
Owner holds cleanup. Batch 01 Department → Country → State → City, then Skill, then Employee. Reverse fixtures reconstructed before native output comparison. Checkpoint 02 corrects dropped AppColumnProperties seed rows and adds narrow EmptyValue / NullableNumericOption support; native output comparison blocked by unavailable SDK. See PHASE06X_BATCH01_COMPATIBILITY_CHECKPOINT.md. No live metadata import or production Apply. Resolve validation, parent membership and concurrency gates before native acceptance. Phase 07 remains ON HOLD.
