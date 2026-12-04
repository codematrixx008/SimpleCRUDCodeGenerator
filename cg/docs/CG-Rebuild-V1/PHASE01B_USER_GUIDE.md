# Phase 01B — Department generation preview: local runtime guide

**This is the two-model development preview, not an installable generated CRUD module.** It uses saved App metadata and the selected project folder, with no Git requirement. No Apply or Remove is enabled. Never replace the working Department models with these partial previews.

## 1. Prerequisites and setup (Windows)

1. Extract the Phase 01B ZIP, for example to `D:\CG-Rebuild\SmartOffice-CodeGenerator`. Use .NET 8 SDK, Node/npm and a reachable SQL Server development database. Keep the old ZIP as backup.
2. Use a separate clone of the common application metadata database. Stop the API before schema updates. Confirm the existing Designer prerequisites; manually execute `database/61_AppColumns_Sql_Properties.sql` against the isolated DB if not already applied. It is additive and does not fill existing values. Do not run generated SQL.
3. Configure the Code Generator `Server` DefaultConnection to this database. Prefer user secrets; from the project root run:

   ```powershell
   dotnet user-secrets set --project Server/CodeGenerator.Api.csproj 'ConnectionStrings:DefaultConnection' '<your development connection string>'
   ```

   Replace the placeholder locally; never share credentials. The supplied Start script runs the API in Development.
4. Run `Start-CodeGenerator.cmd` (starts API on 5000 and React on 5173). Alternatively from root run `npm ci`, `npm run dev`, and in a separate terminal from Server run `dotnet run --no-launch-profile --urls http://localhost:5000` with `ASPNETCORE_ENVIRONMENT=Development`. The existing local settings enable filesystem access and local setup; do not expose the API publicly.

## 2. Make the disposable target

The embedded AC01 source is a test reference, not the generator's output folder. Copy **the contents** of `Server\Templates\SmartOffice\Skeleton\HRMS-AC01\files` to an independent target outside the Code Generator folder. Do not copy over an existing project. From the Code Generator root:

```powershell
$source = (Resolve-Path 'Server\Templates\SmartOffice\Skeleton\HRMS-AC01\files').Path
$target = 'D:\CG-Test\SmartOffice-AC01'
if (Test-Path -LiteralPath $target) { throw 'Choose a fresh target directory' }
New-Item -ItemType Directory -Path $target | Out-Null
Get-ChildItem -LiteralPath $source -Force | Copy-Item -Destination $target -Recurse -Force
Test-Path "$target\client\src\modules\departments\model\DepartmentModel.ts"
Test-Path "$target\server\ptsOffice.Api\Modules\Departments\Models\DepartmentModels.cs"
```

Both `Test-Path` results should be True. If using another target path, keep it outside and separate from the generator folder. Never select a parent directory containing the generator. The app runs on the same machine as these files.

In **Local Development Setup**, choose Project name `SmartOffice-AC01-Test`, mode `Existing Project`, project location `D:\CG-Test\SmartOffice-AC01`. Click Test Configuration, then Save & Continue. Later you can switch the selected folder to your actual repository from existing setup; no change to templates or generator is needed.

## 3. Prepare the Department page

- AppTables: Department should be registered with its real TableId, PrimaryKeyColumnId and standard grid source. For this embedded reference the identifiers are TableId 8380, PK ColumnId 83801, PageKey `departments` and table name `Department`. Use actual values in your DB rather than assigning guessed IDs. The physical model filenames depend on TableName and PageKey.
- AppColumns: use Show all columns if needed. Set approved SQL properties, especially explicit SQL type and nullability. Technical fields must be registered explicitly (no automatic discovery). UI Required is separate.
- Open Department in Designer. Confirm Page -> Parent Tab -> List/Detail -> regular Form Section -> mapped ColumnId. Standard List has one source for the assigned table, correct row key, GridId and Detail navigation. Final Save. Historical flat Department may need a compatible layout in the isolated DB. Do not bypass the mandatory Parent Tab. If the page cannot be saved without changing the real module, use a fresh standard test page; no metadata is fabricated here.
- The current preview deliberately rejects unsupported BIGINT/multi-select/related grids and other out-of-scope contracts. Any error is displayed instead of generating guessed code.

## 4. Generate and review

1. In Designer, **File -> Generate Project…**. The existing unsaved-design guard still applies.
2. Check Target project path at the top. Select the saved Department page (the opened saved page is preselected when eligible). Click **Generate / Refresh**.
3. Left panel: expand `client` and `server`, select a file. Right panel: Original (selected project's current file) vs Generated (new metadata output) with line numbers and colored +/- lines. Compare, Original and Generated buttons switch views. Toggle Show unchanged.
4. B02 and R03 are the only current templates. Their paths should be:
   - `client/src/modules/departments/model/DepartmentModel.ts`
   - `server/ptsOffice.Api/Modules/Departments/Models/DepartmentModels.cs`
5. Existing content may differ substantially: these are model previews, not complete production contracts. Both paths exist in AC01, so Modified or Unchanged is expected depending on actual content. New means that particular target file does not exist. Removed is 0, because absent templates cannot imply file deletion. If a file is not in the selected root, check the path and metadata names. No selection or apply action is needed at this stage.
6. Review metadata notes. Apply Selected is disabled intentionally. The target project is never written by this preview. The existing legacy artifact tools remain present pending controlled cutover; use Generate Project for the fresh engine only.

## 5. Temporary runtime change: AppColumns (recommended)

Do this only in the isolated test database. Record the original setting first.

1. Generate Department once and inspect the models.
2. Close the dialog. AppTables -> Department -> Columns -> edit `CityName` (or any ordinary nullable text column already placed in the Detail form). In General -> SQL Properties, check SQL Data Type is nvarchar. Change **Allow SQL NULL** from Yes to No (or Not set to No). Do not change UI Required. Leave Identity/Computed/RowVersion false as appropriate. Final Save AppColumns; reload to verify it persisted.
3. Return to Designer, reopen the committed Department page if necessary, Final Save layout if changed, then File -> Generate Project -> Generate / Refresh.
4. Expected generated side: C# DTO `public string? CityName` becomes `public string CityName` (with empty-string initializer); TS `cityName: string | null;` becomes `cityName: string;` provided the field maps to that wire name. Compare against original baseline; the exact diff depends on baseline contents. To compare two generated versions, save their staging copies separately or inspect the two run directories.
5. Restore the original metadata setting via the same editor and Final Save. Generate again. No physical business table has been altered by this metadata-only experiment.

## 6. Temporary file tests without changing the DB

Only in the disposable target, not the embedded baseline or actual repository. Close any target IDE/build that locks files.

- **Modified:** Add a temporary comment `// PHASE01B TEMP TEST` to the selected target `DepartmentModel.ts`. Save in VS Code/Visual Studio. Generate / Refresh. The original pane should include the comment, generated pane should not; status Modified. Undo the comment and save.
- **New:** Move `DepartmentModels.cs` out of the target to a safe external backup path (do not delete). Generate / Refresh; its status should be New, original missing. Restore the exact file immediately. The rest of the module is never retired by preview.
- **Unchanged:** On this disposable target only, first back up the original file externally, then manually copy that same relative path from the most recent `Server/GeneratedOutput/page-...` run to the target. Generate again without changing metadata. It should show Unchanged (UTF-8 BOM and consistent CRLF/LF formatting are normalized to match the target). Restore the original backup immediately. **Do not run/build the temporary target while an incomplete model replaces its working file.**

## 7. Where generated files live

`Server/GeneratedOutput/page-<PageId>-<RunId>/` is staging for a single successful run. The relative client/server paths mirror the selected target, and the manifest records the output. It is not the project selection or the actual repository. The UI receives the same in-memory generated content that was staged, plus the original selected-project files. No extra permanent target copy is created by Generate. You can delete old run folders when the generator is idle; do not delete the baseline or selected project. Automated retention is deferred.

## 8. Verification commands

From the generator root:

```powershell
npm ci
npm run test:fresh-model-preview
npm run test:generation:diff
npm run test:sql-column-properties
npm run typecheck
npm run build
dotnet build Server/CodeGenerator.Api.csproj
dotnet run --project tests/CodeGenerator.Rebuild.Phase01 -- --fixture Server
```

The native fixture now includes actual C#/Scriban rendering and comparator New/Modified/Unchanged with an unrelated-file preservation check. Live preview endpoint is `POST /api/generation/fresh-models/preview` (active workspaceId, workspaceRevision, pageId; no target path accepted). Workspace access is local-development only. Current environment executed offline TypeScript and static checks but did not run .NET, SQL or browser. See `PHASE01B_VERIFICATION.md` for status.
