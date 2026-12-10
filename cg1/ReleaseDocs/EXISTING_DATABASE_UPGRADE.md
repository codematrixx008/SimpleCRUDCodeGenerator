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

## HF03 — Optional legacy seed design reset (owner-approved)
On an isolated CG test database only, back up the database and close Designer sessions. Run `database/CodeGenerator/66_Remove_Legacy_Seed_Designs.sql` with its default `@Apply=0` to preview exact seed Page IDs and layout row counts. Set `@Apply=1` and execute the entire batch to delete eligible legacy flat designs. No automatic startup execution. Fresh database: optionally run AFTER all normal setup/upgrade scripts; existing database: do not rerun Combined_Setup or seed scripts. The patch retains AppTables, AppColumns, AppColumnProperties, AppTabs, AppSections, AppGrids, grid sources/columns, toolbar actions, CRUD module registry and business records. Only matching original, unregistered flat Page roots and their layouts/properties are removed; existing explicit Parent Tabs, changed identities and incoming design references are protected. Retained runtime definitions may be reused; old IDs remain reserved. Real Project menu entries driven by deleted AppPages will disappear in this database. New designs may use different Page/Tab/Grid IDs and are not automatically wired to the original authored host. No source code changes; no SQL Server execution in this environment. After commit reopen Designer from DB, discard only stale drafts for deleted designs, and create new designs using correct hierarchy. Protected or otherwise unsupported designs may still block generation; inspect the preview and remaining design inventory.

## HF04 — Optional MPM registry compatibility fix
Supersedes HF03 cleanup SQL only. `database/CodeGenerator/66_Remove_Legacy_Seed_Designs.sql` now supports both schemas: neither MPM registry nor binding column installed, or both installed. A partial installation stops safely. Optional CrudModuleID is queried only in a dynamic SQL statement after checking both schema objects under the metadata transaction lock. Registered pages remain protected; no new column or migration 65 is required for cleanup. Preview remains default @Apply=0; after backup and reviewing eligible rows, explicitly set @Apply=1. No changes to application source, other SQL scripts, business data or generation validation. SQL Server execution remains unverified.


## HF05 optional full design reset
See `HF05_FULL_DESIGNER_RESET.md`. Do not run automatically. ToolbarActions preserved.
