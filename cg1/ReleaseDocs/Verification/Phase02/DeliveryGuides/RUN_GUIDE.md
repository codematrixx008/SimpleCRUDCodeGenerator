# V2 Phase 02 installation and run guide
## Installation and preservation
Extract to `D:\GitProjects\SimpleCRUDCodeGenerator\cg-v2-02` (new sibling; if occupied choose a new empty sibling). Preserve all V1 source, database, workspaces and outputs; no old path needs to be deleted. Do not copy old `node_modules`, `bin`, `obj`, `.env`, secrets or workspace state. The required runnable source tree is:
```
cg-v2-02/
  SmartOffice-CodeGenerator-V2/
    Server/                 # .NET API, Metadata, Designer and Infrastructure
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
Keep the source tree including database scripts, docs and tests for subsequent development. ReleaseDocs and root manifests are not required by the app runtime but must be preserved for audit. No Configure-Bootstrap.ps1, BaseProject/BootstrapSource folder, workspace output or generated files. Optional SQL is not auto-executed. Preserve Phase01 installation as rollback source. Remove no V1 files; if a failed V2 install generated partial node_modules, remove just that V2 node_modules and rerun npm ci.

## A/B Database
Fresh: [FRESH_DATABASE_SETUP.md](ReleaseDocs/FRESH_DATABASE_SETUP.md). Existing: [EXISTING_DATABASE_UPGRADE.md](ReleaseDocs/EXISTING_DATABASE_UPGRADE.md). Same SQL database is read and written directly. Use an isolated database for initial tests. No startup migrations. SQLCMD mode for Combined_Setup.

## Backend configuration
Edit `D:\GitProjects\SimpleCRUDCodeGenerator\cg-v2-02\SmartOffice-CodeGenerator-V2\Server\appsettings.Development.json` (delivered `{}`); example for Windows integrated authentication:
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
cd D:\GitProjects\SimpleCRUDCodeGenerator\cg-v2-02\SmartOffice-CodeGenerator-V2\Server
dotnet --list-sdks
dotnet restore CodeGenerator.Api.csproj
dotnet build CodeGenerator.Api.csproj
dotnet run --project CodeGenerator.Api.csproj --launch-profile http
```
Visual Studio 2022: Open Project/Solution > `Server\CodeGenerator.Api.csproj`; select `http` profile, build then run. http://localhost:5002/swagger. Verify GET `/api/appTables`, `/api/appColumns`, `/api/metadata/choice-groups`, `/api/validations/catalog` (200 JSON; catalog has 57 validators; tables/columns and choice groups seeded by base). Also verify GET `/api/designer/schema-compatibility`, `/api/designer/designs`, `/api/designer/grids`, `/api/designer/crud-modules/capability` before Designer testing. Read errors require database/config correction, not schema auto-installation. If port occupied stop your old V2 process or update launch port, API proxy and CORS together; default differs from V1 5000/5173.

## Frontend startup (PowerShell 2)
```powershell
cd D:\GitProjects\SimpleCRUDCodeGenerator\cg-v2-02\SmartOffice-CodeGenerator-V2
node --version
npm --version
Copy-Item .env.example .env # only when no .env exists; preserve the existing DB draft scope if continuing Phase01
npm ci
npm run build
npm run test:metadata
npm run test:designer
npm run dev
```
Use Node 22 LTS or compatible Vite 5 Node version. `http://localhost:5174` opens AppTables directly; click Designer to open the full-screen design workspace; `/api` Vite dev proxy to localhost:5002. `.env` is ignored by git. Set VITE_DRAFT_SCOPE to a distinct name per DB (e.g. SmartOfficeCGV2). The V2 draft prefix and theme key differ from V1. Preserve the existing Phase01 VITE_DRAFT_SCOPE when reusing the same database; do not clear V1 storage. Use dev server for API integration; preview is not a configured native acceptance deployment. If you change frontend port update server allowed origins; strict port prevents silently choosing another. No workspace registration/new project step.

## Tests
See [TESTING_GUIDE.md](ReleaseDocs/TESTING_GUIDE.md) for release-specific write/readback, draft, validation and UI acceptance. Native build and live testing remain unexecuted in this environment; offline tests passed as recorded.
