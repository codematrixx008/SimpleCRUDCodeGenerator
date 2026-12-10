# Fresh database setup — V2 Phase 02
SQL Server 2019+ (compatibility >=150), SSMS SQLCMD mode. Create a NEW empty test DB e.g. `SmartOfficeCGV2`. Select the correct DB before every script; never run against master or V1 working DB. Paths relative to `SmartOffice-CodeGenerator-V2/`.

1. `database/Combined_Setup.sql` — original Real Project setup, byte-for-byte unchanged. Enable Query > SQLCMD Mode (`:ON ERROR EXIT` present). Run once in the empty DB. It creates the real schema, procedures and base metadata/seed data. Do not blindly rerun a partially failed setup.
2. `database/CodeGenerator/SmartOffice_GBC_V1_CodeGenerator_Over_BaseProject_20261209.sql` — set top-level `@InstallPrerequisites=1`, `@Apply=0`. The missing 58/59/61 schema prerequisites commit independently; reviewed metadata changes roll back in preview. Review output/guards. Then set `@Apply=1`, rerun to commit reviewed metadata only. Standalone 58 -> 59 -> 61 are ALTERNATIVES if explicitly applying prerequisites separately; not additional steps after GBC. Never rerun 58 blindly on upgraded schema. Stop on SQL error; do not bypass guards.
3. `database/CodeGenerator/65_MPM_ModuleIdentity_Proposal.sql` — on this fresh disposable DB only, run once after step 2. Adds the reviewed `AppCrudModules` registry, nullable `AppPages.CrudModuleID`, constraints and indexes. Does not infer or seed module bindings and does not enable generation. Non-idempotent: if both objects already exist, SKIP and verify step 4; if only one exists, STOP and inspect partial installation. This is required for full V1 CRUD-module metadata editor parity.
4. `database/CodeGenerator/Verify_Metadata_Phase01.sql`, `Verify_Phase07_Designer.sql`, `Verify_Generic_Designer.sql`, `Verify_MPM_ModuleIdentity.sql`: read-only. Required tables present; metadata preflight passes; inspect legacy-layout diagnostics (not a failure by itself); MPM verification returns zero missing capabilities. Once API runs, GET `/api/designer/schema-compatibility` must report compatible, GET `/api/designer/crud-modules/capability` Installed=true. Do not equate a static checklist with successful SQL execution.
5. **Only when exercising the reviewed Employee/Addresses specialized related-section contract:** inspect the seven SQL facts and run `database/CodeGenerator/Optional/62_RCS_OwnerMetadata_Patch.sql` after confirming exact registered IDs, types, GridID 1006 and active EMP EntityType. This original guarded script fills missing reviewed SqlDataType only; rejects conflicts. Review before/after data. If the identities differ, stop; do not force the patch. Other supported related records require their own registered metadata, not fabricated defaults.

Optional/60 is legacy-layout defaults review only; 63 duplicates GBC; 64 is a review candidate. Do not execute Optional/ in bulk. No SQL runs on app startup. Original Combined_Setup has no modifications. SQL execution and data-dependent guards were not run in this environment.

## Phase03
No new SQL migration or seed data. Existing compatible Phase02 database requires no additional upgrade; use the same read-only prerequisite checks. Generate does not execute SQL deployment or modify metadata.

## Phase04
No SQL changes. Phase03-compatible database needs no additional upgrade. Source Explorer reads only the private generated filesystem, not SQL.

## Phase05
No new SQL files or migrations. Reuse the documented compatible Phase02 schema. Generation is read-only and requires saved eligible metadata. Native SQL verification remains unexecuted.
