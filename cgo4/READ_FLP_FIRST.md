# FLP-V1 — latest cumulative framework-layout testing candidate

**Mandatory architecture:** `SmartOffice-CodeGenerator/docs/FRAMEWORK_LAYOUT_GENERATION_CONTRACT.md` (also see `SmartOffice-CodeGenerator/AGENTS.md`). This supersedes the GLC-V1 generated `.css` fallback. Read `FLP_HANDOFF/IMPLEMENTATION_STATUS.md` and evidence for exact status. No database migration or BootstrapSource change for FLP.

## Start a fresh Generation Only workspace

1. Stop old .NET and React instances. Extract this full ZIP to a clean new folder, e.g. `D:\GitProjects\SimpleCRUDCodeGenerator\cg04` (use your actual repo drive). Keep `SmartOffice-CodeGenerator` and `BootstrapSource` siblings. Do not copy old `Workspaces`, `WorkspaceState`, old output or App_Data state. Preserve old install as backup. Historical TESTING_BACKUP and handoff files are evidence, not runtime inputs.
2. Reuse your working fresh SQL DB if prior setup succeeded. FLP does not need any additional SQL script. Verify the actual API database has `dbo.AppLayoutProperties` and eight Sql* metadata columns on `dbo.AppColumns` (see READ_GLC_FIRST.md for prior database prerequisite check). If creating a completely new DB, follow the previous AR03 + CG 58/59/61 + GBC reviewed SQL setup sequence. Do not apply the optional GLC policy candidate until its native acceptance; do not run base setup against existing DB.
3. Edit only the `ConnectionStrings:DefaultConnection` setting in `SmartOffice-CodeGenerator/Server/appsettings.Development.json` to your working SQL connection; retain the supplied `Workspaces` Development flags. `appsettings.json` already contains blank/default workspace roots for package-relative WDS paths. Do not copy absolute paths from old cg01/cg03. `EnableRegistryWrites` and `EnableFreshTestApply` remain false.
4. Open `Server/CodeGenerator.Api.csproj` in Visual Studio. Rebuild and run `http` launch profile; verify `http://localhost:5000/api/appTables` using your local host. In PowerShell from `SmartOffice-CodeGenerator`: `npm ci`, `npm run build`, `npm run dev`. Open `http://localhost:5173` in Incognito or a new profile.
5. Local Development Setup: workspace name `FLPClean01`, Generation Only, Managed storage. Test Configuration then Save & Continue. Old output not reused. In Designer create a unique new Employee-based page, List/Detail tabs, Detail and Addresses sections using 4+4 outer spans in 8-column canvas. Use registered Addresses GridID 1006/EMP relationship, save/reopen. Use new PageID, not assumed 1. Existing 12-column designs remain 12-column in database.
6. Generate Project -> Included Designs Only -> include the saved new page -> Inspect Scope -> Generate/Refresh. Inspect preview R05 DetailForm and SG03 Add/Edit TSX. Expect two `BsPageColumn xl={6}` outer sections for 4+4; no generated `.css` or `<style>` and no layout inline `style`. Existing registered authored CSS imports are permitted. Test same with narrow Add/Edit control stack, multi-row and nested sections. If unsupported geometry, inspect named LayoutIDs rather than forcing CSS fallback.
7. Remaining GLC/GBC native acceptance/write-validation/legacy design issues are not fixed by this layout-only correction. Do not bypass blockers. No claim of successful full Employee CRUD or publication until native checks pass. If old GLC CSS exists in an older output, do not copy it into this fresh workspace; do not delete developer-owned CSS blindly. Existing workspace retirement requires ownership review; no automatic cleanup on the original Real Project.

## Test commands (on a host with .NET 8 / Node)

```powershell
cd SmartOffice-CodeGenerator
python scripts/test-flp-contract.py
dotnet run --project tests/CodeGenerator.Generation.Tests -- . --flp-layout
dotnet run --project tests/CodeGenerator.Generation.Tests -- . --gow-batch2
```

The first is an offline/source oracle. The next two are native C# fixture checks. Then run native SQL/backend/frontend/browser/target tests from the architecture contract. This package is not native accepted.
