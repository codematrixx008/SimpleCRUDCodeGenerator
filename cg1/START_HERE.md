# Latest cumulative candidate — TFA-V1

CG-V2 TFA-V1 source refactoring candidate; partial source implementation, native and runtime acceptance pending. Use a separate test installation. Read `ReleaseDocs/Verification/TFA-V1/SmartOffice_TFA_V1_Local_Update_20261210.md` and phase/test reports before proceeding. No TFA SQL changes. Earlier guides below are historical and do not override this gate.

---

# Latest cumulative release — GCF-V1 formatting candidate

Use `SmartOffice_CG_V2_GCF_V1_Source_Candidate_20261210.zip` (includes HF01–HF07). For the existing HF07 local installation use the affected-files overlay, not a full project replacement. Read [GCF_V1_FORMATTING.md](ReleaseDocs/GCF_V1_FORMATTING.md) first. Node and local Prettier/TypeScript dependencies (`npm ci --include=dev`) are required for actual generation; formatting precedes final hashing/publication. No new SQL upgrade. Native acceptance and real formatter execution remain pending here. Historical HF01–HF07 instructions below are retained for traceability, not the latest release selection.

---

# SmartOffice Code Generator V2 — Phase 05 project-wide generation
Cumulative source candidate: Metadata + Designer + core generation + Source Explorer + project-wide orchestration. Native build, SQL, actual rendering and browser acceptance remain unexecuted. Arbitrary Drawer/Custom non-SectionList roots do not have a canonical renderer in the V1 reference; they are explicit blockers, not silently skipped. No target host publication.

Extract into a new `D:\GitProjects\SimpleCRUDCodeGenerator\cg-v2-05` folder. Preserve earlier versions. Read RUN_GUIDE.md, ReleaseDocs/FRESH_DATABASE_SETUP.md, EXISTING_DATABASE_UPGRADE.md, TESTING_GUIDE.md and KNOWN_ISSUES.md. No new SQL upgrade. Use isolated compatible DB and a separate local draft/output identity for each DB.

## Quick start
1. Configure the existing compatible DB or follow the fresh SQL guide. Do not run SQL against an existing DB automatically.
2. Server: configure appsettings.Development.json, then `dotnet restore`, `dotnet build`, `dotnet run --launch-profile http`.
3. Project root: `npm ci`, `npm run build`, `npm run dev`. React localhost:5174; API localhost:5002/swagger.
4. Final Save all designs. File > Generate Project opens a project summary (no active Page required). Review design statuses, then Generate. Output is Server/GeneratedOutput/project-<UTC>-<GUID>/. Inspect source tree and files in the existing viewer.
5. Native acceptance and known limitations are in ReleaseDocs. All saved active candidates are considered; any blocked design stops the whole run. Existing completed Page runs remain on disk and readable by their original APIs, but the project popup recovers only project runs.

## HF02 superseding baseline
Use `SmartOffice_CG_V2_Phase05_HF02_20261210.zip` for subsequent development. Includes HF01 and HF02. See ReleaseDocs/HF02_COMPILE_FIX.md. Native compilation remains unverified.

## HF04 — Optional MPM registry compatibility fix
Supersedes HF03 cleanup SQL only. `database/CodeGenerator/66_Remove_Legacy_Seed_Designs.sql` now supports both schemas: neither MPM registry nor binding column installed, or both installed. A partial installation stops safely. Optional CrudModuleID is queried only in a dynamic SQL statement after checking both schema objects under the metadata transaction lock. Registered pages remain protected; no new column or migration 65 is required for cleanup. Preview remains default @Apply=0; after backup and reviewing eligible rows, explicitly set @Apply=1. No changes to application source, other SQL scripts, business data or generation validation. SQL Server execution remains unverified.

## HF06 generation filesystem diagnostics
Latest cumulative baseline: SmartOffice_CG_V2_Phase05_HF06_20261210.zip. Replace only Server/CodeGeneration/Api/GenerationController.cs for an existing HF05 installation; rebuild and restart the API. Retry generation and check the backend log for the original filesystem exception. No SQL changes. Underlying local IO failure and native compilation remain unverified.


## TFA-V1 R2 continuation
Use the new R2 Local_Update guide in ReleaseDocs/Verification/TFA-V1-R2. Runtime acceptance remains pending; do not replace the existing installation.
