# Latest cumulative candidate — TFA-V1

CG-V2 TFA-V1 source refactoring candidate; partial source implementation, native and runtime acceptance pending. Use a separate test installation. Read `ReleaseDocs/Verification/TFA-V1/SmartOffice_TFA_V1_Local_Update_20261210.md` and phase/test reports before proceeding. No TFA SQL changes. Earlier guides below are historical and do not override this gate.

---

# Latest cumulative release — GCF-V1 formatting candidate

Use `SmartOffice_CG_V2_GCF_V1_Source_Candidate_20261210.zip` (includes HF01–HF07). For the existing HF07 local installation use the affected-files overlay, not a full project replacement. Read [GCF_V1_FORMATTING.md](ReleaseDocs/GCF_V1_FORMATTING.md) first. Node and local Prettier/TypeScript dependencies (`npm ci --include=dev`) are required for actual generation; formatting precedes final hashing/publication. No new SQL upgrade. Native acceptance and real formatter execution remain pending here. Historical HF01–HF07 instructions below are retained for traceability, not the latest release selection.

---

# V2 Phase 05 installation and run guide
## Installation and preservation
Extract to `D:\GitProjects\SimpleCRUDCodeGenerator\cg-v2-05` (new sibling; if occupied choose a new empty sibling). Preserve all V1 source, database, workspaces and outputs; no old path needs to be deleted. Do not copy old `node_modules`, `bin`, `obj`, `.env`, secrets or workspace state. The required runnable source tree is:
```
cg-v2-05/
  SmartOffice-CodeGenerator-V2/
    Server/                 # .NET API, Metadata, Designer, Core Generation and Infrastructure
    src/                    # React metadata UI, Designer, shared layout
    database/
      Combined_Setup.sql
      CodeGenerator/        # prerequisites, GBC upgrade, verification
        Optional/           # future/review-only historical SQL
    scripts/                # offline regression scripts
    docs/                   # retained architecture contracts
    package.json
    package-lock.json
    tsconfig.json
    vite.config.ts
    index.html
    .env.example
  ReleaseDocs/              # evidence, instructions; archival only at runtime
  START_HERE.md
  RUN_GUIDE.md
  MANIFEST.json
  PACKAGE_MANIFEST.json
```
Keep the source tree including database scripts, docs and tests for subsequent development. ReleaseDocs and root manifests are not required by the app runtime but must be preserved for audit. No Configure-Bootstrap.ps1, BaseProject/BootstrapSource folder, workspace output or pre-generated files. Server/GeneratedOutput is created on successful Generate; it is excluded from build and ZIP. Optional SQL is not auto-executed. Preserve Phase03, Phase02 and Phase01 installations as rollback sources. Remove no V1 files; if a failed V2 install generated partial node_modules, remove just that V2 node_modules and rerun npm ci.

## A/B Database
Fresh: [FRESH_DATABASE_SETUP.md](ReleaseDocs/FRESH_DATABASE_SETUP.md). Existing: [EXISTING_DATABASE_UPGRADE.md](ReleaseDocs/EXISTING_DATABASE_UPGRADE.md). Same SQL database is read and written directly. Use an isolated database for initial tests. No startup migrations. SQLCMD mode for Combined_Setup.

## Backend configuration
Edit `D:\GitProjects\SimpleCRUDCodeGenerator\cg-v2-05\SmartOffice-CodeGenerator-V2\Server\appsettings.Development.json` (delivered `{}`); example for Windows integrated authentication:
```json
{
  "ConnectionStrings": {
    "DefaultConnection": "Server=localhost;Database=SmartOfficeCGV2;Trusted_Connection=True;TrustServerCertificate=True;Encrypt=True;"
  }
}
```
For a named instance use `Server=localhost\\SQLEXPRESS` inside JSON. Replace server/database with actual SQL instance/name. For SQL authentication use .NET user secrets (do not save passwords in a shared ZIP): from Server `dotnet user-secrets set "ConnectionStrings:DefaultConnection" "Server=YOUR_SERVER;Database=YOUR_DB;User Id=YOUR_USER;Password=YOUR_PASSWORD;Encrypt=True;TrustServerCertificate=True;"`. Environment variable `ConnectionStrings__DefaultConnection` overrides JSON/user secrets. Appsettings.json ships empty connection string and Metadata:EnableLocalWrites=true; allowed CORS origins localhost/127.0.0.1:5174. Write filter also requires Development and loopback. Do not expose API over LAN or disable write guard. Local development only; no application authentication. No WDS paths or feature flags are required because workspace is excluded by owner scope.

## Backend startup (PowerShell 1)
```powershell
cd D:\GitProjects\SimpleCRUDCodeGenerator\cg-v2-05\SmartOffice-CodeGenerator-V2\Server
dotnet --list-sdks
dotnet restore CodeGenerator.Api.csproj
dotnet build CodeGenerator.Api.csproj
dotnet run --project CodeGenerator.Api.csproj --launch-profile http
```
Visual Studio 2022: Open Project/Solution > `Server\CodeGenerator.Api.csproj`; select `http` profile, build then run. http://localhost:5002/swagger. Verify GET `/api/appTables`, `/api/appColumns`, `/api/metadata/choice-groups`, `/api/validations/catalog` (200 JSON; catalog has 57 validators; tables/columns and choice groups seeded by base). Also verify GET `/api/designer/schema-compatibility`, `/api/designer/designs`, `/api/designer/grids`, `/api/designer/crud-modules/capability` before Designer testing. Read errors require database/config correction, not schema auto-installation. If port occupied stop your old V2 process or update launch port, API proxy and CORS together; default differs from V1 5000/5173.

## Frontend startup (PowerShell 2)
```powershell
cd D:\GitProjects\SimpleCRUDCodeGenerator\cg-v2-05\SmartOffice-CodeGenerator-V2
node --version
npm --version
Copy-Item .env.example .env # only when no .env exists; preserve the existing DB draft scope if continuing Phase01
npm ci
npm run build
npm run test:metadata
npm run test:designer
npm run test:generation
npm run test:output
npm run dev
```
Use Node 22 LTS or compatible Vite 5 Node version. `http://localhost:5174` opens AppTables directly; click Designer to open the full-screen design workspace; `/api` Vite dev proxy to localhost:5002. `.env` is ignored by git. Set VITE_DRAFT_SCOPE to a distinct name per DB (e.g. SmartOfficeCGV2). The V2 draft prefix and theme key differ from V1. Preserve the existing Phase01 VITE_DRAFT_SCOPE when reusing the same database; do not clear V1 storage. Use dev server for API integration; preview is not a configured native acceptance deployment. If you change frontend port update server allowed origins; strict port prevents silently choosing another. No workspace registration/new project step.

## Tests
See [TESTING_GUIDE.md](ReleaseDocs/TESTING_GUIDE.md) for release-specific write/readback, draft, validation and UI acceptance. Native build and live testing remain unexecuted in this environment; offline tests passed as recorded.

## Project-wide source generation
Final Save all working designs; no active Page selection required. Open File > Generate Project. The popup loads all committed metadata under one serializable read transaction, classifies designs and shows counts. Inactive designs excluded; unsupported/ambiguous active designs block. Reference-only declared authored owners require host verification. Click Generate (single footer action). The API recaptures the committed metadata; changed fingerprint rejects generation until popup is reopened. Browser drafts are never generation input. No SQL writes.

Output is `Server/GeneratedOutput/project-<UTC>-<GUID>/` with client and server trees and generation-manifest.json. New runs are committed by atomic final manifest-file publication within the private output directory; failed attempts leave previous successful output. Shared registered CRUD is 15 + 8 per Page. Unbound ordinary Page: 23. Generic SectionList and linked Add/Edit popup use canonical V1 SG01/SG02/SG03; declared authored SectionList uses its reviewed declared contract (SG01/SG03, existing authored schema/styles). No generated CSS. Arbitrary Drawer, non-SectionList Component and non-AddEdit Popup are not supported; fix/disable the unsupported design only by deliberate owner decision, never automatically. The host is not included.

GET `/api/generation/project-scope` returns a revision and design inventory. POST `/api/generation/generate-project` with `{ "expectedRevision": "<actual project-scope revision>" }`. GET `/api/generation/output/latest?pageId=0` recovers a completed project run. Existing `POST /api/generation/generate` and positive PageID recovery are preserved for ordinary single-module callers. Tree/file endpoints unchanged. Local Development guard unchanged. Keep different database installations/output directories separate.

File explorer, read-only viewer, search, tabs, splitter and maximize remain. No user target path, compare, Apply, export or host changes. Do not copy old generated files into this clean ZIP; if deliberately retaining runs, stop both processes and copy only complete non-linked runs for the same DB. Never copy .pending directories. Native fixture: `dotnet run --project tests/CodeGenerator.CoreGeneration.Tests -- .` from project root. See testing guide for actual acceptance; all native tests pending here.

## HF03 — Optional legacy seed design reset (owner-approved)
On an isolated CG test database only, back up the database and close Designer sessions. Run `database/CodeGenerator/66_Remove_Legacy_Seed_Designs.sql` with its default `@Apply=0` to preview exact seed Page IDs and layout row counts. Set `@Apply=1` and execute the entire batch to delete eligible legacy flat designs. No automatic startup execution. Fresh database: optionally run AFTER all normal setup/upgrade scripts; existing database: do not rerun Combined_Setup or seed scripts. The patch retains AppTables, AppColumns, AppColumnProperties, AppTabs, AppSections, AppGrids, grid sources/columns, toolbar actions, CRUD module registry and business records. Only matching original, unregistered flat Page roots and their layouts/properties are removed; existing explicit Parent Tabs, changed identities and incoming design references are protected. Retained runtime definitions may be reused; old IDs remain reserved. Real Project menu entries driven by deleted AppPages will disappear in this database. New designs may use different Page/Tab/Grid IDs and are not automatically wired to the original authored host. No source code changes; no SQL Server execution in this environment. After commit reopen Designer from DB, discard only stale drafts for deleted designs, and create new designs using correct hierarchy. Protected or otherwise unsupported designs may still block generation; inspect the preview and remaining design inventory.

## HF04 — Optional MPM registry compatibility fix
Supersedes HF03 cleanup SQL only. `database/CodeGenerator/66_Remove_Legacy_Seed_Designs.sql` now supports both schemas: neither MPM registry nor binding column installed, or both installed. A partial installation stops safely. Optional CrudModuleID is queried only in a dynamic SQL statement after checking both schema objects under the metadata transaction lock. Registered pages remain protected; no new column or migration 65 is required for cleanup. Preview remains default @Apply=0; after backup and reviewing eligible rows, explicitly set @Apply=1. No changes to application source, other SQL scripts, business data or generation validation. SQL Server execution remains unverified.

## HF06 generation filesystem diagnostics
Latest cumulative baseline: SmartOffice_CG_V2_Phase05_HF06_20261210.zip. Replace only Server/CodeGeneration/Api/GenerationController.cs for an existing HF05 installation; rebuild and restart the API. Retry generation and check the backend log for the original filesystem exception. No SQL changes. Underlying local IO failure and native compilation remain unverified.

## HF07 output publication
See [HF07_WINDOWS_OUTPUT_PUBLICATION.md](ReleaseDocs/HF07_WINDOWS_OUTPUT_PUBLICATION.md). Final manifest is the completion marker; no populated-directory rename. Incomplete directories (including old `.pending-*`) are not successful runs. Native Windows retest pending.


## TFA-V1 R2 continuation
Use the new R2 Local_Update guide in ReleaseDocs/Verification/TFA-V1-R2. Runtime acceptance remains pending; do not replace the existing installation.
