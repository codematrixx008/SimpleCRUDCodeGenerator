# Existing database — no automatic upgrade
Use an isolated backup/clone first. Never rerun Combined_Setup on an existing DB. Stop concurrent metadata writers, verify the actual database and record before-run facts. If already compatible, there is no SQL upgrade for Designer other than optional capability installation if absent.

1. Read-only `database/CodeGenerator/Verify_Metadata_Phase01.sql`, `Verify_Phase07_Designer.sql`, `Verify_Generic_Designer.sql`. When API runs check GET `/api/designer/schema-compatibility`. If prerequisites missing, identify which reviewed 58/59/61 schema migration is required. Use fresh guide's guarded GBC prerequisite switch only on compatible base and preview with @Apply=0. GBC @Apply=1 is an explicit owner-approved metadata correction, not mandatory for already compatible custom metadata. Do not overwrite custom metadata. Review backup before schema changes.
2. Check `SELECT OBJECT_ID(N'dbo.AppCrudModules',N'U') AS RegistryObject, COL_LENGTH(N'dbo.AppPages',N'CrudModuleID') AS BindingColumn;`. If both exist, run `Verify_MPM_ModuleIdentity.sql` (zero missing capabilities); do not rerun 65. If both absent, Designer supports legacy designs; to exercise the full MPM registry editor on a disposable clone run `65_MPM_ModuleIdentity_Proposal.sql` once, then verify. If partial or incompatible, stop. No existing bindings are inferred. V1 guard prevents deletion/reassignment of registered Pages pending later ownership workflow.
3. Review optional 62 only for the matching Employee/Addresses contract (see fresh guide); it is not a generic upgrade. Never blanket-set SQL types. No automatic schema or metadata update at startup.
4. Preserve existing .env draft scope and browser origin if continuing Phase 01 drafts for the same DB. For a different DB use a unique VITE_DRAFT_SCOPE; do not share drafts across DBs. Keep V1 separate.

Native SQL verification has not been executed for this release. All SQL scripts are manually run by the owner in the selected database; metadata edits and explicitly requested module registration are separate UI writes.

## Phase03
No new SQL migration or seed data. Existing compatible Phase02 database requires no additional upgrade; use the same read-only prerequisite checks. Generate does not execute SQL deployment or modify metadata.

## Phase04
No SQL changes. Phase03-compatible database needs no additional upgrade. Source Explorer reads only the private generated filesystem, not SQL.

## Phase05
No new SQL files or migrations. Reuse the documented compatible Phase02 schema. Generation is read-only and requires saved eligible metadata. Native SQL verification remains unexecuted.
