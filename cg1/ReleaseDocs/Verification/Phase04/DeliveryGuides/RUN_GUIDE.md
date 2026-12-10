# V2 Phase 04 installation and run guide
## Installation and preservation
Extract to `D:\GitProjects\SimpleCRUDCodeGenerator\cg-v2-04` (new sibling; if occupied choose a new empty sibling). Preserve all V1 source, database, workspaces and outputs; no old path needs to be deleted. Do not copy old `node_modules`, `bin`, `obj`, `.env`, secrets or workspace state. The required runnable source tree is:
```
cg-v2-04/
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
Edit `D:\GitProjects\SimpleCRUDCodeGenerator\cg-v2-04\SmartOffice-CodeGenerator-V2\Server\appsettings.Development.json` (delivered `{}`); example for Windows integrated authentication:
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
cd D:\GitProjects\SimpleCRUDCodeGenerator\cg-v2-04\SmartOffice-CodeGenerator-V2\Server
dotnet --list-sdks
dotnet restore CodeGenerator.Api.csproj
dotnet build CodeGenerator.Api.csproj
dotnet run --project CodeGenerator.Api.csproj --launch-profile http
```
Visual Studio 2022: Open Project/Solution > `Server\CodeGenerator.Api.csproj`; select `http` profile, build then run. http://localhost:5002/swagger. Verify GET `/api/appTables`, `/api/appColumns`, `/api/metadata/choice-groups`, `/api/validations/catalog` (200 JSON; catalog has 57 validators; tables/columns and choice groups seeded by base). Also verify GET `/api/designer/schema-compatibility`, `/api/designer/designs`, `/api/designer/grids`, `/api/designer/crud-modules/capability` before Designer testing. Read errors require database/config correction, not schema auto-installation. If port occupied stop your old V2 process or update launch port, API proxy and CORS together; default differs from V1 5000/5173.

## Frontend startup (PowerShell 2)
```powershell
cd D:\GitProjects\SimpleCRUDCodeGenerator\cg-v2-04\SmartOffice-CodeGenerator-V2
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

## Core Generation
1. In Designer, open an active Standard Main Page, such as Department, with one parent tab, List grid and Detail form controls. Review SQL properties and write policy. For registered modules bind the reviewed CRUD module using the existing Designer flow. Final Save All; reload if a revision is stale.
2. File > Generate Project… > Generate. No automatic metadata save, no target path, no workspace registration, no generated SQL deployment, and no Real Project changes. The server reads a serializable committed metadata snapshot. A registered module includes all committed member Pages. Related Section / Popup generation is explicitly rejected in this phase.
3. Check the returned relative directory under `Server/GeneratedOutput/<module>-<UTC>-<GUID>/`. The run contains `client/src/modules/...`, `server/ptsOffice.Api/Modules/...`, and `generation-manifest.json`. A new run never overwrites earlier output; `.pending-*` represents an incomplete run, not a successful run. Review notes/codes are retained and source emission is not native acceptance.
4. For a registered module expect 15 shared + 8 per Page (23/31/39 for 1/2/3). A legacy unbound standard Page emits 23. Verify the returned manifest and file content. The source references the Real Project framework; no complete target host is bundled or modified.
5. Native fixture (requires restored .NET SDK packages; no database): from V2 project root `dotnet run --project tests/CodeGenerator.CoreGeneration.Tests -- .` . This is a separate test, not a server endpoint. It checks actual Scriban rendering, C# syntax, registered membership and private output in a disposable temporary folder.
6. To call API directly, use `POST /api/generation/generate` with JSON `{ "pageId": <saved PageID>, "expectedRevision": "<Revisions[PageID] from GET /api/designer/pages/{PageID}>" }`. Only Development loopback with configured allowed origin and Metadata:EnableLocalWrites. Use the actual persisted revision, not a placeholder.
No new SQL upgrade is introduced by Phase04. Existing compatible Phase02 database requires no rerun.

## Phase04 generated source explorer
- File > Generate Project opens the wide popup. The current selected saved Page's latest completed run (initiated for that PageID) is recovered from its manifest, even after closing/restarting. If the revision differs, the UI labels it previous saved revision. No automatic generation or SQL write.
- Generate remains the only footer action. Successful generation replaces the displayed run, auto-loads the file tree, and opens a source file. Failed generation leaves the prior run visible. Refresh reloads the current run/tree (or retries latest when no run exists).
- Expand/collapse/search the left tree; resize with the splitter, maximize/restore the window. Select files to open read-only tabs. Search and copy source on the right. C#/TS/TSX/JSON/SQL line-oriented coloring, line numbers on ordinary files; large files use plain-text fallback with match line indication. Manifest itself is viewable. No compare, apply, export or arbitrary path.
- Existing completed Phase03 outputs use the same format. If you intentionally want to retain previous runs in this new installation, after stopping both processes copy only the complete non-linked run directories from old `Server/GeneratedOutput/` to the new one. Not required. Never copy `.pending-*`. Keep output separate when changing database/server configuration; latest recovery is by initiating PageID, not a cross-database registry. The output folder is local developer-owned, not public.
- API: `GET /api/generation/output/latest?pageId=...`, `GET /api/generation/output/{runId}/tree`, `GET /api/generation/output/{runId}/file?path=<URL encoded manifest relative path>`; Development loopback only. No new database migration.
- `npm run test:output` is additional offline regression. Native fixture and local browser acceptance are required before declaring runtime verified.
