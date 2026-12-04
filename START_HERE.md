# SmartOffice Code Generator — AR03 B03 / BaseProject v1

Use the clean ZIP for local development. Both cumulative and clean ZIPs contain identical complete application source. The cumulative ZIP additionally preserves the preceding B01–B03 handoffs and evidence. No old source pack is restored. Native integrated acceptance is still open.

## 1. Extract and keep projects separate

Extract to a new directory, for example `D:\Development\CG-AR03\SmartOffice-CodeGenerator`. Keep your Real Project in an independent directory, e.g. `E:\Projects\PTSOfficeEmployee_AR03`. Never select the Generator root, any child (including `BaseProject`), or its parent as the target. Do not run or edit the embedded BaseProject directly: its files are hash-pinned copy data. It contains the latest supplied AR03 source, with the previous reviewed owner-preview overlay and 11 excluded non-deployment verification files.

## 2. Fresh common SQL database (SSMS)

Use SQL Server 2019+ with database compatibility >=150. Create a NEW empty user database (example `ptsOfficeEmployee_AR03_Test`). Select it in the SSMS query window, not master or an existing database. In Query > SQLCMD Mode enable SQLCMD, then open and execute:

`SmartOffice-CodeGenerator/BaseProject/database/Utilities/Combined_Setup.sql`

Stop and inspect any errors; do not rerun a partially installed database. Execute the following from `SmartOffice-CodeGenerator/database/` against the same database in order:

1. `58_Designer_Layout_Extensions.sql`
2. `59_Generic_Designer_Roots.sql`
3. `60_BSYNC_Legacy_Layout_Defaults.sql` (review optional baseline alignment; only exact old default matches are changed)
4. `61_AppColumns_Sql_Properties.sql`

The new SQL metadata columns are nullable; their values are not automatically backfilled. Verify required SQL properties before regenerating existing tables. Contact V1 is optional: use its separate guarded setup script only once, after setting ExpectedDatabase to the actual isolated DB name, and create/commit its Designer page separately. No database schema changes were introduced by this relocation. Never rerun 58 alone after 59; it can reset the expanded constraint.

## 3. Run Code Generator API — Visual Studio

Open `SmartOffice-CodeGenerator/Server/CodeGenerator.Api.csproj` in Visual Studio with the .NET 8 SDK and ASP.NET workload. Configure `Server/appsettings.json`:

```json
"ConnectionStrings": {
  "DefaultConnection": "Server=.;Database=ptsOfficeEmployee_AR03_Test;Integrated Security=True;TrustServerCertificate=True;"
}
```

Use your actual SQL instance and database. Existing Development user secrets may override this JSON. Do not store credentials in shared source. Select the `http` launch profile, build (Ctrl+Shift+B), run (F5). Swagger: http://localhost:5000/swagger. `appsettings.Development.json` enables local workspace setup; no custom startup script or PowerShell is required.

## 4. Run Code Generator frontend — VS Code

Open `SmartOffice-CodeGenerator/` in VS Code. Use a Command Prompt terminal and Node.js (22 recommended).

```cmd
npm ci
npm run dev
```

Open http://localhost:5173. Vite proxies `/api` to port 5000. For a normal frontend build check use `npm run build`. No mandatory launcher.

## 5. Initialize or choose the external Real Project

First screen: Local Development Setup. Enter a name and the full absolute external project location. Select `New Project` for a new empty/nonexistent directory; select `Existing Project` for your existing compatible external AR03 source. Click Test Configuration, then Save & Continue. For New mode use Initialize Project > review the skeleton preview > Apply Selected Changes to create the external project. The provider copies only the 1,870 verified source entries; the BaseProject inventory itself is not copied. Existing mode does not overwrite your entire Real Project. Generated modules go only to the approved external target, after preview/review, never to BaseProject.

## 6. Run the external Real Project

Open `E:\Projects\PTSOfficeEmployee_AR03\server\ptsOffice.Api\ptsOffice.Api.csproj` in Visual Studio; use the `ptsOffice.Api` profile (HTTP 5089, HTTPS 7247). Set its `appsettings.json` DefaultConnection to the SAME fresh database, not the original production DB. Build and run.

Open the external project's `client/` folder in VS Code. Use Command Prompt:

```cmd
npm ci
npm run dev -- --port 5178 --strictPort
```

Browse http://localhost:5178. The Real Project Vite proxy targets http://127.0.0.1:5089. Port 5178 is already allowed by the supplied AR03 API CORS config; it avoids collision with Generator 5173. Both apps can run simultaneously. If using 5173 for the Real Project, first stop the Generator frontend.

## 7. First local acceptance

Verify Generator startup, SQL metadata loading, target selection, New initialization (if selected), Designer page save/reopen, Contact or supported module Generate/Preview. Review files before applying. Fresh module Apply is off by default in the JSON configuration. After successful native preview/build and only for a disposable external target, the existing restricted test-Apply config can be enabled in `Server/appsettings.Development.json` (merge these keys with existing Workspaces settings): `EnableFreshTestApply: true` and `FreshApplyTestRoot: <exact absolute external target path>`; leave `EnableFreshApply` disabled. Restart API to pick up config; review all changes and verify rollback. Do not enable broad Apply for production as a startup step. Native .NET/Scriban, full React semantic build, generated target compilation, actual New/Existing registration, mounted browser UI and Apply/rollback acceptance remain open for this release. Previous B03 isolated browser/source checks are not native acceptance.

Historical docs retain their original version names/paths for audit only. The active provider and contract use generic BaseProject naming; legacy portable identity and rollback scope are accepted for compatibility, not used as new project defaults. Existing HOLD items remain unchanged.
