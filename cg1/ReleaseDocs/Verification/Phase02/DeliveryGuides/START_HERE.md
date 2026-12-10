# SmartOffice Code Generator V2 — Phase 02
Cumulative independent V2 source: Phase 01 AppTables/AppColumns plus approved DS01–DS10 Designer scope. Source candidate; native acceptance pending. No Code Generation, generated file viewer, workspace provisioning, comparison, export of generated project, templates or BootstrapSource. Original Combined_Setup.sql remains standalone and unchanged.

Extract into NEW `D:\GitProjects\SimpleCRUDCodeGenerator\cg-v2-02`. Do not merge/replace V1 or Phase01. Use [RUN_GUIDE.md](RUN_GUIDE.md), [fresh SQL](ReleaseDocs/FRESH_DATABASE_SETUP.md), [existing DB](ReleaseDocs/EXISTING_DATABASE_UPGRADE.md), [testing](ReleaseDocs/TESTING_GUIDE.md), [known issues](ReleaseDocs/KNOWN_ISSUES.md), [changes](ReleaseDocs/RELEASE_CHANGES.md), [continuation](ReleaseDocs/CONTINUATION_GUIDE.md).

## Quick start
1. SQL Server 2019+, SSMS SQLCMD mode, Visual Studio/.NET 8 SDK, Node/npm. Follow fresh/existing SQL guide; no startup migration.
2. Configure Server/appsettings.Development.json (or user secrets); `dotnet restore`, `dotnet build`, `dotnet run --launch-profile http` in Server.
3. From project root `npm ci`, `npm run build`, `npm run dev`; open http://localhost:5174. API http://localhost:5002/swagger. AppTables opens first, then Designer navigation. No workspace path required.
4. Save Draft uses browser localStorage only; Final Save uses Designer API and SQL transaction. Check live readback on isolated DB, then reopen. Explicit global metadata/CRUD registry editors have their own save actions.

No credentials, dependency folders or compiled artifacts bundled. Native .NET/React build, real SQL execution and browser acceptance were not completed in the available environment; do not claim native-tested release.
