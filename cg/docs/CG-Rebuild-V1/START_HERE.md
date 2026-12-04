> Historical rebuild record. Current AR03 base location is `SmartOffice-CodeGenerator/BaseProject/`; use the latest package START_HERE.md for local startup. Old version-specific paths below document past checkpoints, not current instructions.

# Phase 02 — current working source

11/23 templates source implemented, native execution pending. See [PHASE02_PLAN.md](PHASE02_PLAN.md) and [PHASE02_VERIFICATION.md](PHASE02_VERIFICATION.md). Use the Phase 01B user guide for the same selected workspace setup, migration, Designer Final Save and Generate Project. It now displays the standard CRUD preview (11 candidate files), not just the two models. Apply remains disabled. No ZIP created for this checkpoint at user request. The historical instructions below describe Phase 01/01B.

# Phase 01B update — start here

Use [PHASE01B_USER_GUIDE.md](PHASE01B_USER_GUIDE.md) and [PHASE01B_PLAN.md](PHASE01B_PLAN.md) first. `File -> Generate Project` now opens the fresh model-only, selected-workspace split preview. The older Phase 01 description below is historical; a read-only HTTP preview now exists. No target apply is enabled.

# CG-Rebuild-V1 — Phase 01 + AppColumns SQL properties (2026-12-02)

**Before starting this updated API, manually apply `database/61_AppColumns_Sql_Properties.sql` to the common isolated development database.** See `APP_COLUMNS_SQL_PROPERTIES.md` for setup, fields, example and acceptance checks. No SQL is executed automatically.

## Scope and state
Phase 01 source implementation only: a fresh, generic, staging-only model generator (B02 and R03). Original upload is the working baseline. Designer layout persistence, production generation route, workspace apply, shared registration and real target remain unchanged. The existing AppColumns metadata read/write APIs and editor are extended by the approved migration. All older template packs and historical code remain unchanged until the single-engine migration; they are not read by the fresh preview engine. Do not use this preview as a complete CRUD module. No automatic SQL execution.

## Corrected source-of-truth decision
The user supersedes the previous physical-catalog approach. Model, controller, repository and applicable SQL generation must use AppTables, AppColumns and existing application metadata only. No sys catalog queries, INFORMATION_SCHEMA or business-table discovery. AppColumn now carries the eight user-approved SQL properties. Existing rows retain unknown values until explicitly configured. D016/D017 record remaining production SQL/concurrency requirements. Do not use UI IsRequired as physical NOT NULL. No other metadata columns/tables are approved. Controllers and SQL are not implemented in Phase 01.

## Entry points
From the project root, with .NET 8 SDK and packages available:

```powershell
dotnet build Server/CodeGenerator.Api.csproj
dotnet run --project tests/CodeGenerator.Rebuild.Phase01 -- --fixture Server
```

Fixture command builds the existing server plus new source, renders actual Scriban with fresh synthetic Alpha/Beta snapshots, checks deterministic output, C# syntax, registered fields, preview nullability, no invented concurrency/defaults, rejection and staging behavior; uses a temporary folder which is deleted. It never contacts SQL.

For an isolated development DB with a committed **standard** Designer Page and explicit Parent Tab, configure the existing SQL connection using an environment variable (do not put credentials in source or paste them in chat):

```powershell
$env:ConnectionStrings__DefaultConnection = '<isolated development DB connection string>'
dotnet run --project tests/CodeGenerator.Rebuild.Phase01 -- --db Server 1234
Remove-Item Env:ConnectionStrings__DefaultConnection
```

Replace 1234 with an actual committed PageId. The fresh `GenerationMetadataReader.ReadAsync` reads the snapshot using only application-owned metadata tables. It reuses the existing relational page projection without invoking the Designer schema catalog prerequisite check; existing Designer callers retain their original check. A successful run creates `Server/GeneratedOutput/page-<PageId>-<run-id>/` with two files in target-relative hierarchy and `preview-manifest.json`. Each run is isolated and does not overwrite target files. Output is excluded from web project compilation and Git. Missing required page/table/column identities and unsupported logical field types fail. Unknown SQL properties are logged; explicit SqlIsNullable determines non-key model nullability, otherwise nullable preview is retained; no production write/SQL contract is inferred. Historical Department may fail explicit Parent Tab checks; do not relax the lock to accommodate it. A fresh standard page is recommended for live preview. No live DB was available here.

## Source flow
`ModuleCodeGenerator.GenerateAsync` -> GenerationMetadataReader (AppTables + AppColumns + committed layout/grid metadata) -> `GenerationMetadataBuilder.Build` -> `BackendTokenBuilder` + `ReactTokenBuilder` -> `TemplateCatalog.StandardCrud` -> `ScribanRenderer` -> `StagingFileWriter`.

`ScribanRenderer` is intentionally small and new: the old `TemplateRepository` is bound to its legacy manifest and `TemplateContextFactory` dispatch, so it is not a dependency. The same existing Scriban package is used. No additional package was introduced. The approved manual AppColumns schema extension is separate from the Base source. New template content and output paths render through the same strict renderer.

## Read next
- `SEQUENTIAL_PLAN.md` — ordered work and acceptance gates.
- `TEMPLATE_TRACKER.md` — all 23 initial IDs; only B02/R03 source implemented, native verification pending.
- `DEFERRED_GENERATION_REGISTER.md` — unsupported contracts, dependencies and decisions.
- `VERIFICATION.md` — executed checks vs pending checks; no claim of native or SQL execution.
- `SOURCE_CHANGE_MANIFEST.json` — baseline comparison including SHA-256.

## Latest checkpoint — Phase 03 partial
17/23 source templates. B05/B07 explicitly ON HOLD pending the updated real project from the user. See PHASE03_PLAN.md and PHASE03_VERIFICATION.md. The preview remains read-only; no complete module or production apply. No new ZIP at this checkpoint.

## Latest checkpoint — Phase 04 R05
18/23 source templates; see PHASE04_R05_PLAN.md and PHASE04_R05_VERIFICATION.md. R05 layout source complete, native and browser gate pending. R09 not started; B05/B07 held. Cumulative working source retained, no new ZIP. The fixture command now expects 18 files.

## Latest checkpoint — Phase 04 R09 (supersedes preceding historical checkpoint)
19/23 source templates. All 14 React template sources are present; 5/9 backend sources. See PHASE04_R09_LEGACY_AUDIT_AND_PLAN.md (original audit), PHASE04_R09_IMPLEMENTATION.md, PHASE04_R09_VERIFICATION.md and PHASE04_R09_CHANGE_MANIFEST.json. Apply remains disabled. B05/B07 remain on hold; B08/B09 next after review. Use existing manual AppColumns migration if not applied. No new migration. The fixture command expects 19 files. Native .NET/Scriban, live DB and complete target/browser verification remain outstanding.

## Latest checkpoint — Phase 04 B08/B09 (supersedes R09)
21/23 source templates; React 14/14 and .NET 7/9. B05/B07 only remaining individual templates, held pending revised real project. Read `PHASE04_B08_B09_LEGACY_AUDIT_AND_PLAN.md` and `PHASE04_B08_B09_VERIFICATION.md`. Fixture now expects 21 files and includes actual generated backend inputs/rules compile and execution checks when SDK available. Apply disabled; no new migration; native/live acceptance still outstanding. No new ZIP requested for this checkpoint. Next audit: shared registrations and SQL generation; do not activate incomplete DI/service registrations.

## Latest checkpoint — Phase 05A (supersedes B08/B09 checkpoint)
21/23 individual sources, plus selected-AC01 shared registration preview. B05/B07 remain held. `Generate Project` uses `GenerateWorkspacePreviewAsync` and stages one combined preview of applicable module and shared files. Central grid references in R02/R06/R12 are paired with the host catalogs. Existing registrations remain intact; new DI activation, SQL, ownership, Apply and rollback remain gated. Read `PHASE05A_SHARED_REGISTRATION_LEGACY_AUDIT_AND_PLAN.md`, `PHASE05A_IMPLEMENTATION.md`, `PHASE05A_VERIFICATION.md` and `PHASE05A_CHANGE_MANIFEST.json`. Do not replace Base until user supplies and authorizes the revised Real Project; then re-audit 01–05A and re-run native/live acceptance. No new ZIP at this checkpoint.

## Latest checkpoint — AR02 reference intake (supersedes AC01 as development reference only)
User supplied the exact clean AR02 Real Project. Immutable copy and per-file inventory in `Server/Templates/SmartOffice/Reference/HRMS-AR02/`; review `AR02_BASELINE_INTAKE_AND_COMPATIBILITY_AUDIT.md` and `AR02_AC01_FILE_COMPARISON.csv`. AC01 remains the pinned active initialization/preview contract until explicit AR02 compatibility cutover. 21/23 templates unchanged; B01/B04/B06 require AR02 alignment; B05/B07 remain on hold until contract review. No ZIP, no target writes, no native acceptance.

## Latest AR02 source checkpoint
AR02 is now the default New workspace source-copy contract and required Existing workspace for the fresh generation preview. Select a separate AR02 target folder, not the embedded Reference folder. New mode copies only the hash-pinned 1,771 clean source files; AC01 remains immutable for rollback and historical review. Use manually reviewed Designer metadata migration(s) including 61; the clean owner archive does not contain all older tooling or the accepted AC01 schema composition. All 23 standard template sources present. Apply disabled for business generation, including legacy AR02 apply endpoints. Read `AR02_IMPLEMENTATION_AND_VERIFICATION.md` for executed vs pending tests. No new ZIP requested.

## Phase 05B source checkpoint
23/23 standard CRUD templates retained. SQL01 optional metadata deployment review artifact is included in Generate preview when supported. See PHASE05B_SQL_METADATA_LEGACY_AUDIT_AND_IMPLEMENTATION.md and phase05b-checks.txt. No business table/CRUD SP generation, no database execution, no canonical SQL composition. Existing registered metadata and reviewed Designer extensions required. Destination conflicts require separate reviewed migration. Native acceptance pending; Apply remains disabled.

## Latest checkpoint — Phase 06 (supersedes earlier preview-only implementation descriptions)
Phase 06A–D fresh workspace lifecycle source connected. Read PHASE06_IMPLEMENTATION.md, PHASE06_VERIFICATION.md and PHASE06_USER_GUIDE.md. Apply remains **default off**; explicitly configured disposable test root only after native acceptance. 23 templates + shared registration + SQL01 retained; production release not approved. No native or live acceptance in this environment. Phase 07 and 08 pending.
