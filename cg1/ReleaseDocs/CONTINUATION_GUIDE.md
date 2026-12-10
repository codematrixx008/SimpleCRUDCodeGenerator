# Latest cumulative release — GCF-V1 formatting candidate

Use `SmartOffice_CG_V2_GCF_V1_Source_Candidate_20261210.zip` (includes HF01–HF07). For the existing HF07 local installation use the affected-files overlay, not a full project replacement. Read [GCF_V1_FORMATTING.md](GCF_V1_FORMATTING.md) first. Node and local Prettier/TypeScript dependencies (`npm ci --include=dev`) are required for actual generation; formatting precedes final hashing/publication. No new SQL upgrade. Native acceptance and real formatter execution remain pending here. Historical HF01–HF07 instructions below are retained for traceability, not the latest release selection.

---

# SmartOffice Code Generator V2 — Phase 05 project-wide generation
Cumulative source candidate: Metadata + Designer + core generation + Source Explorer + project-wide orchestration. Native build, SQL, actual rendering and browser acceptance remain unexecuted. Arbitrary Drawer/Custom non-SectionList roots do not have a canonical renderer in the V1 reference; they are explicit blockers, not silently skipped. No target host publication.

Extract into a new `D:\GitProjects\SimpleCRUDCodeGenerator\cg-v2-05` folder. Preserve earlier versions. Read RUN_GUIDE.md, ReleaseDocs/FRESH_DATABASE_SETUP.md, EXISTING_DATABASE_UPGRADE.md, TESTING_GUIDE.md and KNOWN_ISSUES.md. No new SQL upgrade. Use isolated compatible DB and a separate local draft/output identity for each DB.

Phase05 is the latest V2 development candidate, Phase04 the rollback baseline. V1 immutable reference. ProjectGenerationScope / Snapshot / Dependencies reused from V1; ProjectCodeGenerator orchestrates all candidates and registered groups, canonical section token builder and four templates. Source only, no host registration modifications. Preserve scope/revision validation, full membership, artifact ownership, byte-equal deduplication, path/hash guards and atomic private writer. Project output recovery uses PageId=0 plus Scope=Project; legacy positive PageID remains separate. No new metadata tables. Do not automatically expand scope. PG07 arbitrary roots and native acceptance remain incomplete; see known issues.

## HF01 superseding baseline
Use `SmartOffice_CG_V2_Phase05_HF01_20261210.zip` for subsequent development. See HF01_COMPILE_FIX.md. Native build remains unverified.

## HF02 superseding baseline
Use `SmartOffice_CG_V2_Phase05_HF02_20261210.zip` for subsequent development. Includes HF01 and HF02. See ReleaseDocs/HF02_COMPILE_FIX.md. Native compilation remains unverified.

## HF03 — Optional legacy seed design reset (owner-approved)
On an isolated CG test database only, back up the database and close Designer sessions. Run `database/CodeGenerator/66_Remove_Legacy_Seed_Designs.sql` with its default `@Apply=0` to preview exact seed Page IDs and layout row counts. Set `@Apply=1` and execute the entire batch to delete eligible legacy flat designs. No automatic startup execution. Fresh database: optionally run AFTER all normal setup/upgrade scripts; existing database: do not rerun Combined_Setup or seed scripts. The patch retains AppTables, AppColumns, AppColumnProperties, AppTabs, AppSections, AppGrids, grid sources/columns, toolbar actions, CRUD module registry and business records. Only matching original, unregistered flat Page roots and their layouts/properties are removed; existing explicit Parent Tabs, changed identities and incoming design references are protected. Retained runtime definitions may be reused; old IDs remain reserved. Real Project menu entries driven by deleted AppPages will disappear in this database. New designs may use different Page/Tab/Grid IDs and are not automatically wired to the original authored host. No source code changes; no SQL Server execution in this environment. After commit reopen Designer from DB, discard only stale drafts for deleted designs, and create new designs using correct hierarchy. Protected or otherwise unsupported designs may still block generation; inspect the preview and remaining design inventory.

## HF04 — Optional MPM registry compatibility fix
Supersedes HF03 cleanup SQL only. `database/CodeGenerator/66_Remove_Legacy_Seed_Designs.sql` now supports both schemas: neither MPM registry nor binding column installed, or both installed. A partial installation stops safely. Optional CrudModuleID is queried only in a dynamic SQL statement after checking both schema objects under the metadata transaction lock. Registered pages remain protected; no new column or migration 65 is required for cleanup. Preview remains default @Apply=0; after backup and reviewing eligible rows, explicitly set @Apply=1. No changes to application source, other SQL scripts, business data or generation validation. SQL Server execution remains unverified.


## HF05 optional full design reset
See `HF05_FULL_DESIGNER_RESET.md`. Do not run automatically. ToolbarActions preserved.

## HF07 output publication
See [HF07_WINDOWS_OUTPUT_PUBLICATION.md](HF07_WINDOWS_OUTPUT_PUBLICATION.md). Final manifest is the completion marker; no populated-directory rename. Incomplete directories (including old `.pending-*`) are not successful runs. Native Windows retest pending.
