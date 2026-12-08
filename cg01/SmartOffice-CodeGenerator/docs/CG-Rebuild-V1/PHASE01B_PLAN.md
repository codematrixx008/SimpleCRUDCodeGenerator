# Phase 01B — approved Sample B: implementation plan and status

Goal: one fresh App-metadata-only generator -> staged B02/R03 -> compare against the existing selected project -> Visual Studio-style split view, no target writes. Existing workspace configuration, Designer persistence, AppColumns editor, Base and backup/rollback remain unchanged. Do not alter the real SmartOffice project or activate incomplete CRUD apply.

| ID | Sequential task | Implementation | Acceptance |
|---|---|---|---|
| B01 | Freeze corrected Phase 01 + SQL properties source | Complete | ZIP source comparison |
| B02 | Confirm two AC01 Department paths and selected workspace contracts | Complete | Both source paths exist; active setup/revision |
| B03 | Expose same fresh generator result plus in-memory rendered files, no duplicate render | Implemented | CLI preserved; native fixture pending |
| B04 | Reuse existing safe source reader and path validation | Implemented | New/Modified/Unchanged, UTF-8 target formatting; native fixture pending |
| B05 | Local-only preview endpoint, enforce selected workspace and revision | Implemented | POST preview only; recheck selection before response; live HTTP pending |
| B06 | Wire File -> Generate Project to fresh model preview | Implemented | Existing Final Save guard preserved; live browser pending |
| B07 | Saved page selection and active folder header | Implemented | No hardcoded module IDs or destination path |
| B08 | Expandable relative folder tree and status marks | Implemented | Compiled TS tests passed |
| B09 | Side-by-side original/generated line diff and full-source tabs | Implemented | Compiled TS tests passed; browser pending |
| B10 | Hide unchanged option, status totals, review notes, no Apply/Remove | Implemented | Source wiring checks passed; runtime pending |
| B11 | Fresh template/SQL property regression probes | Passed offline | Existing TS tests + static App-only audit |
| B12 | Native comparison fixture, Department live test and reversible scenarios | Fixture implemented; execution pending | .NET 8 and isolated SQL required |
| B13 | Local user guide and cumulative packaging | Complete | CRC, manifest and original comparison |

## Decisions and boundaries
- Active workspace is required; backend does not accept a free-form target path. Existing workspace validation and local access filter reused. Response is a point-in-time read, not a durable apply authorization; refresh after edits.
- Staging folder retained for review/history; no new output framework. Same engine renders once and returns staged result and content. No target write endpoint or removal inference. Static files may be compared but cannot be adopted or modified by this phase.
- Display New (+), Modified (M), Unchanged (check), Removed always 0. Exact equality compares generated text encoded in target's UTF-8 BOM/newline convention. Modified does not grant ownership or write permission. The existing three-way conflict/apply mechanism will be used at the production integration gate; not reimplemented here.
- Existing legacy endpoints/source remain for baseline initialization and historical artifact tools until single production cutover. Generate Project menu now points at fresh preview. No additional production generation option was introduced. Other old individual artifact commands have not yet been retired.
- Initial 2/23 templates unchanged. No changes to database migrations, metadata persistence, target source, Base packs, or workspace settings. Existing preview models do not satisfy all current CRUD write/concurrency contracts. No SQL execution or metadata inference from physical catalogs.

## Updated cumulative plan
01 Fresh engine and B02/R03 source (2/23) -> M01 AppColumns SQL properties (source) -> 01B Preview and selected workspace compare (this delivery) -> 02 remaining P1 (11/23) -> 03 P2 (19/23) -> 04 P3 (23/23) -> 05 applicable SQL/shared registration -> 06 selected apply, backup/rollback and Designer Final Save integration -> 07 single production cutover and old Base cleanup -> 08 integrated regression. Continue multiple related template batches with focused checks. Unsupported requirements go to deferred register, no guessing/hardcoding. Verify native preview and live setup before treating Phase 01B as runtime-accepted.
