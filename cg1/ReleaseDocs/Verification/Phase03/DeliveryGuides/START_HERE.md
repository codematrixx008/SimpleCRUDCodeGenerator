# SmartOffice Code Generator V2 — Phase 03 Core Generation
Cumulative Phase01 Metadata + Phase02 Designer + approved CG01–CG12 Standard CRUD source generation. Source candidate; native acceptance pending. V1 is immutable. No target project modification, bootstrap, comparison, Apply, export or specialized related generation.

Extract into NEW `D:\GitProjects\SimpleCRUDCodeGenerator\cg-v2-03`. Preserve V1 and Phase01/02. Read [RUN_GUIDE.md](RUN_GUIDE.md), [fresh SQL](ReleaseDocs/FRESH_DATABASE_SETUP.md), [existing DB](ReleaseDocs/EXISTING_DATABASE_UPGRADE.md), [testing](ReleaseDocs/TESTING_GUIDE.md), [known issues](ReleaseDocs/KNOWN_ISSUES.md), [changes](ReleaseDocs/RELEASE_CHANGES.md).

## Quick start
1. SQL Server, SSMS, .NET 8 SDK, Node/npm. No Phase03 SQL upgrade; reuse compatible Phase02 DB or execute documented fresh sequence.
2. Configure Server/appsettings.Development.json; `dotnet restore`, `dotnet build`, `dotnet run --launch-profile http` in Server.
3. Project root: `npm ci`, `npm run build`, `npm run dev`; React http://localhost:5174, API http://localhost:5002/swagger.
4. Designer: select a saved Main Page, Final Save, File > Generate Project… > Generate. Inspect `Server/GeneratedOutput/<run>/generation-manifest.json`. No target app integration.
5. Run local native fixture and acceptance described in testing guide. This delivery has not executed actual generation, native build or live SQL/browser testing in the available environment.
