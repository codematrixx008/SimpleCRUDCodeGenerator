# CG-CLEAN-V1 — historical resource boundary

Authoritative recovery archive: `SmartOffice_CodeGenerator_Contact_V1_B03_Final_20261204.zip` in `/SmartOfficeFromUI/`. SHA-256 `87e0938a076dcad3cf23aca4de766ecd6d481336627186f591e466fd20d97f1f`. Do not replace the current Generator with this archive. Restore only a reviewed resource at its original relative path. `archived-resources.json` records every excluded path and exact SHA-256. No automatic retrieval, fallback to AR02, schema migration or target conversion.

## Resource groups
- `baseline/`: historical November 30 baseline ZIP, December 1 reference ZIP and SkeletonCandidate. Legacy diff/download/related code paths needing them report `BASELINE_MISSING`. Configured baseline archives still require the original reviewed hash.
- `Server/Templates/SmartOffice/Skeleton/files`, `Skeleton/manifest.json`, `Skeleton/HRMS-Dec01`, `Skeleton/HRMS-AC01`: historical project initialization and legacy review/integration inputs. The original code and target contract IDs remain. Missing historical resources block those operations; restored resources still use the original manifest/source checks.
- `Server/Templates/SmartOffice/Composition/AC01-Designer`: historical accepted AC01 composition, required by AC01 SQL integration. Not a substitute for current AR02 metadata SQL.
- `Server/CodeGeneration/Metadata/AuthoredSectionContract.cs`: historical registry already excluded from compilation. Current declared SectionGrid and authored templates stay intact.
- `docs/CG-Rebuild-V1`: large historical CSV/JSON manifests, generated comparisons and verification logs. Narrative Markdown was deliberately retained because unique decisions may still be useful. Current contracts, HOLD register, current acceptance evidence and test source remain.

## Restore
Use `python scripts/restore-archived-resources.py <original-B03.zip> --prefix <exact relative file or directory>` from the project root. Repeat for each required group. The helper checks the complete archive SHA-256 and each selected resource SHA-256; it rejects overwrites of differing files. This does not restore a historical engine or run SQL. A historical full-suite run may require multiple groups. For a fully historical test workspace, extract the original B03 separately rather than polluting lean delivery.

## Current architecture and decisions
Authoritative generation remains committed App* metadata, generic tokens and 23 Standard CRUD candidates. GR03 AR02 reference and current new/existing project workflows are retained. Preserve unified Create/Edit, owner-bound disabled presentation, explicit AuditRole, GridId, UTC, layout mappings, ownership/Apply/rollback, all supported controls and temporal gates. No new metadata, no automatic Department RowVersion, City V1, Contact V2, Relationship Designer, or legacy functional cleanup. Contact B03 previous native/live acceptance remains historical evidence, not rerun by this cleanup. See `CG-Rebuild-V1/LOCKED_ARCHITECTURE_REFERENCE.md`, `DEFERRED_GENERATION_REGISTER.md`, `TEMPLATE_TRACKER.md` and the Contact B03 live report. Earlier phase instructions are historical, not authority to replay patches or change HOLD decisions.

## CL08 runtime verification and historical recovery limit

Current lean AR02 initialization, native generation, committed-metadata Preview/Apply/rollback, target builds and Designer browser checks passed in CL08; see `CG_CLEAN_V1_CL08_RUNTIME_ACCEPTANCE_20261204.md` for actual scope and evidence. Selective restoration of the historical HRMS group passed its original integrity checks and a 1,707-file HTTP Preview in a disposable copy. Historical mode restrictions remain active.

The older generic skeleton manifest also names `client/src/app/generated/modules.ts`, which is absent even from the original B03 recovery ZIP and this index (expected 408 bytes / SHA-256 `16c56dfc93f21e5f9ecc9c3a1cac6cac6ef8b24f11d34826e1ab9ee74f78ab09`). Restoring the indexed generic skeleton group therefore does not make that historical operation available. Keep its missing-resource guard; do not invent payloads, relabel targets or claim complete historical restoration. This pre-existing recovery gap does not affect active AR02.

## Historical test and preparation commands
The following files were flagged by the static audit for old resource/dispatch references. Some are source-only and can still run; tests that actually load missing resources must restore them first. A failed/blocked historical test is not a pass. This list is lexical, not exhaustive; check each test's input paths. No historical test was silently skipped or deleted.

- `scripts/audit-bsync-source.py`
- `scripts/build-p14-fixture-project.py`
- `scripts/compare-dec01-department-artifacts.py`
- `scripts/hrms-base.py`
- `scripts/prepare-dec01-base.py`
- `scripts/prepare-dec01-department-grid.py`
- `scripts/prepare-dec01-department.py`
- `scripts/prepare-v2-base-review.py`
- `scripts/test-cp05-r04-dispatch.cjs`
- `scripts/test-dec01-backend-pack.py`
- `scripts/test-dec01-backend-source.py`
- `scripts/test-dec01-grid-review-ui.cjs`
- `scripts/test-dec01-integration-review.py`
- `scripts/test-dec01-react-pack.py`
- `scripts/test-dec01-sql-metadata-source.py`
- `scripts/test-dec01-standard-fixture.py`
- `scripts/test-generation-source.cjs`
- `scripts/test-gmg-phase2-react-source.cjs`
- `scripts/test-hrms-workspace-source.py`
- `scripts/test-hrms-workspace-ui.cjs`
- `scripts/test-local-workspace-config.py`
- `scripts/test-m03-closure.py`
- `scripts/test-m03-source-flow.py`
- `scripts/test-m03-sync.py`
- `scripts/test-m04-source.py`
- `scripts/test-m04-sql-dependencies.py`
- `scripts/test-m04-template-parity.py`
- `scripts/test-project-planner-source.cjs`
- `scripts/test-rebuild-r05.py`
- `scripts/test-rsg-host-browser.cjs`
- `scripts/test-target-schema-contract.cjs`
- `scripts/test-v2-department-comparison.py`
- `scripts/test-workspace-target-build.py`
- `scripts/verify-rsg-native.py`
- `tests/CodeGenerator.Generation.Tests/Ac01BaselineChecks.cs`
- `tests/CodeGenerator.Generation.Tests/Dec01DepartmentBackendChecks.cs`
- `tests/CodeGenerator.Generation.Tests/Dec01DepartmentGridModelChecks.cs`
- `tests/CodeGenerator.Generation.Tests/Dec01DepartmentIntegrationChecks.cs`
- `tests/CodeGenerator.Generation.Tests/Dec01DepartmentReactChecks.cs`
- `tests/CodeGenerator.Generation.Tests/Dec01DepartmentSchemaChecks.cs`
- `tests/CodeGenerator.Generation.Tests/Dec01StandardModuleChecks.cs`
- `tests/CodeGenerator.Generation.Tests/DepartmentBackupChecks.cs`
- `tests/CodeGenerator.Generation.Tests/F04LocalSetupChecks.cs`
- `tests/CodeGenerator.Generation.Tests/GmgPhaseThreeWorkspaceChecks.cs`
- `tests/CodeGenerator.Generation.Tests/GmgPhaseTwoCoreChecks.cs`
- `tests/CodeGenerator.Generation.Tests/HrmsBaseWorkspaceChecks.cs`
- `tests/CodeGenerator.Generation.Tests/M03FoundationChecks.cs`
- `tests/CodeGenerator.Generation.Tests/M03ModuleChecks.cs`
- `tests/CodeGenerator.Generation.Tests/M03SafetyChecks.cs`
- `tests/CodeGenerator.Generation.Tests/P13SqlChecks.cs`
- `tests/CodeGenerator.Generation.Tests/P14GenericFixtureChecks.cs`
- `tests/CodeGenerator.Generation.Tests/Program.cs`
- `tests/CodeGenerator.Generation.Tests/ProjectPlannerChecks.cs`
- `tests/CodeGenerator.Generation.Tests/RelatedSectionGenerationChecks.cs`
- `tests/CodeGenerator.Generation.Tests/WorkspaceLifecycleChecks.cs`
