# TFA-V1 exact local update and execution instructions (candidate)

Current owner location: `D:\GitProjects\SimpleCRUDCodeGenerator\cg1\CodeGenerator`. Do **not** replace it now: candidate is not native accepted. Prefer an empty sibling `D:\GitProjects\SimpleCRUDCodeGenerator\cg1\CodeGenerator-TFA-V1-R2-Test`. Extract cumulative ZIP to a temporary release folder and copy the *contents* of its `SmartOffice-CodeGenerator-V2` folder to the empty test directory (not another nested source folder). Preserve root MANIFEST/PACKAGE_MANIFEST and ReleaseDocs separately as release evidence. Do not copy old node_modules, bin, obj, GeneratedOutput, .env, secrets or local workspace state. Existing cg1 stays untouched, rollback is switching back to it.

Affected-files ZIP is for a later exact GCF-V1 baseline only, not HF07 or older. Its source paths are relative to the CodeGenerator root. Verify every existing changed-file before hash in Changed_File_Inventory JSON against your current GCF installation, then apply listed modified/added files only to a backed-up test copy. No deletions, no SQL changes. PATCH_MANIFEST.json is verification evidence, not a runtime input. Do not overwrite local settings. Prefer cumulative archive for test.

## PowerShell (root)

```powershell
Set-Location 'D:\GitProjects\SimpleCRUDCodeGenerator\cg1\CodeGenerator-TFA-V1-R2-Test'
dotnet --list-sdks
node --version
npm --version
npm ci --include=dev
npm run test:template-first
npm run test:metadata
npm run test:designer
npm run test:generation
npm run test:output
node scripts/test-project-generation.cjs
npm run test:generated-formatting
npm run build
dotnet restore Server/CodeGenerator.Api.csproj
dotnet build Server/CodeGenerator.Api.csproj
$env:SMARTOFFICE_TFA_CAPTURE_DIR = 'D:\GitProjects\SimpleCRUDCodeGenerator\cg1\TFA-V1-Capture-01'
dotnet run --project tests/CodeGenerator.CoreGeneration.Tests -- .
Remove-Item Env:SMARTOFFICE_TFA_CAPTURE_DIR
```

Use a new capture directory each run. Stop if any check fails. Native fixture tests require no live SQL connection, but actual API generation requires compatible committed metadata in an isolated DB. Do not reuse live DB for acceptance. No TFA DB upgrade: no `ALTER`, reset, cleanup or seed scripts needed against existing compatible DB. For empty isolated DB, follow retained `ReleaseDocs/FRESH_DATABASE_SETUP.md` exactly; inspect `database/Combined_Setup.sql` and explicit existing prerequisites before running. Do not run historical scripts 66/67. Use SQL Server backup/restore of a compatible DB if permitted, or fresh setup in isolated test instance.

Configure `Server/appsettings.Development.json` in the test copy only, example:

```json
{"ConnectionStrings":{"DefaultConnection":"Server=localhost;Database=SmartOfficeCGV2_TFA_Test;Trusted_Connection=True;TrustServerCertificate=True;Encrypt=True;"}}
```

Use your actual isolated database name/server; do not publish credentials. V2 local write guard requires Development and loopback. Backend PowerShell from root: `dotnet run --project Server/CodeGenerator.Api.csproj --launch-profile http`. Swagger `http://localhost:5002/swagger`. Frontend separate PowerShell from same root: `npm run dev`, `http://localhost:5174`. Keep `npm ci` dependencies in the CG root for the final generated formatter. Start Visual Studio from `Server/CodeGenerator.Api.csproj` if preferred. Verify metadata capability and committed pages via existing read-only GETs listed in retained RUN_GUIDE before any generation. Test isolated fixtures/designs, not deleted historical designs in live DB.

Single Page ordinary CRUD: select saved page and Generate; related Section/Popup must use File > Generate Project. Review artifact output in existing viewer, ensure only successful manifest-complete output visible. Compare intermediate/final capture and actual GCF candidate fixture before promotion. No auto deployment, DB migration or Real Project write. If local acceptance fails, retain cg1 and report exact build/test error; do not label source as stable.

Use the R2 complete source candidate, or overlay only on the exact original GCF source using R2 inventory. Do not apply R2 cumulative overlay to the earlier TFA candidate.
