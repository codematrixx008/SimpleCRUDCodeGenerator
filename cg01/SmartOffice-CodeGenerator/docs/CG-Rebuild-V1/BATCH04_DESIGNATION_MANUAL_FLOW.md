# Batch 04 — Designation manual-flow acceptance

Purpose: prove a **new** basic CRUD module can be created from SQL + application metadata using the same Designer and generator as Department, without adding module-specific generator code. No AR02/target modifications or production Apply. RowVersion registration and live Employee metadata Save/Reload remain held. Designation SQL/Designer persistence is a separate proposed isolated acceptance, explicitly requested by owner.

## Test inputs and decisions

- New `dbo.Designation`, singular physical name, plural page/module name `Designations`, route `designations`.
- Proposed new test IDs only: TableId 9700; ColumnIds 97001–97005; collisions checked before SQL registration. Page, Tab, Section, Grid, Layout and Source identities are allocated by existing Designer service in a live run, not the fixture. Offline positive IDs are synthetic and never deployment IDs. Offline GridId 1998 conforms to Standard grid export range; it is not a reservation.
- INT IDENTITY key; Code NVARCHAR(30) required; Name NVARCHAR(150) required; Description NVARCHAR(500) nullable; IsActive BIT non-null default 1. No new custom business rules, RowVersion, audit fields, unique code constraint, or soft-delete contract assumed. SQL hard delete in disposable test module only.
- `IsStandardGridSource=true` enables new-module discovery; no registration in generator. Hide Id, link Name, search Code/Name/Description. Four editable controls TXT/TXT/TXA/CHK. Enable Add/Edit/Delete and Save/Back To List explicitly (default List toolbar does not expose Add as a quick button).

## Actual manual acceptance sequence (not executed against SQL here)

1. Prepare a disposable AR02 database named `SmartOffice_Designation_Test`; use actual baseline schema and reviewed CG migrations 58/59/61 as applicable. Point both apps to this test database. Copy target source to disposable folder and select it in Local Development Setup. Never use production.
2. In SSMS run `tests/fixtures/designation-manual-flow/01-create-designation-and-register.sql` manually. It checks database name, collisions and prerequisites, then creates table and basic AppTables/AppColumns entries transactionally. No Designer rows inserted. Save returned rows as evidence.
3. In CG AppColumns select Designation; open each full column editor and set **SQL Properties** from `02-appcolumns-additional-metadata.json`. SQL Data Type, Allow SQL NULL, SQL Identity, SQL Computed, SQL RowVersion; IsActive SQL Default Expression `1`. Computed expression and scale blank for all. Final Save; reload and compare actual five rows. If `.env` explicitly restricts `VITE_DESIGNER_TABLE_IDS`, include 9700 or clear restriction in test configuration.
4. Designer > New Design: `Designations`, root Page, purpose Main, Primary Table Designation, add TabControl. List + Detail automatically appear. On List configure new Standard grid (hidden ID; linked Name; visible four business columns; search text only), Detail section with four controls; enable Add/Edit/Delete and Save/Back To List. Final Save (Ctrl+Enter). Reopen Saved Page and confirm actual assigned IDs, hierarchy, all controls and grid columns. Do not import simulated snapshot as committed metadata.
5. Designer > File > Generate Project… > Standard CRUD Preview for the committed Designations page. Existing fresh endpoint `POST /api/generation/fresh-models/preview` takes active workspace ID/revision and committed PageId. Capture its actual JSON response from browser Network panel; run `node scripts/verify-designation-preview.cjs Designation-Preview.json` from CG root. Verify 23 individual files (14 React, 9 .NET) plus applicable shared registrations (sidebar, runtime/type GridId, Program.cs DI) and SQL01 review-only metadata file. `05-expected-file-inventory.json` is expected paths derived from catalog, NOT rendered code. Review all diagnostics; no production Apply. The target's en/hi common locale files do not contain the new `Designations` key; existing composer intentionally leaves translation keys for review and may block Apply until supplied. Proposed translations: en `Designations`, hi `पदनाम`. Add them only in disposable target as a reviewed developer change if desired; no target file changed here. Other registration decisions must be reviewed rather than assumed successful.
6. Optional follow-on acceptance after output review: approve Apply only to disposable target; build both projects and test live Grid, Add/Get/PATCH/Delete, required fields, string lengths, nullable description, boolean false and no change to omitted PATCH values. Existing Apply/backup/rollback protections remain. Native preview existence does not certify build or CRUD.

## Offline checks actually executed

`node scripts/test-designation-manual-flow.cjs` compiles the real TS factory/serializer/deserializer and module-discovery logic, creates a new page using `initializeTabControl`, configures grid through `newGridSettings`, serializes draft, simulates server ID assignment, reopens and verifies stable geometry/grid. Produces new draft and offline scaffold snapshot. It validates 23 actual template files exist and inventories their expected paths. No new production generator code.

Optional native-only smoke (not substitute for manual flow):

```powershell
dotnet build Server/CodeGenerator.Api.csproj
dotnet run --project tests/CodeGenerator.Rebuild.Phase01 -- --scaffold-fixture Server tests/fixtures/designation-manual-flow/04-offline-scaffold-snapshot.json Designation-Basic-Test-Output
```

Use a new output directory outside Server. This fixture invokes existing native engine only; synthetic IDs and revision marker are not actual DB results. Live workspace preview is the acceptance gate for the owner's manual workflow.

## Actual blocker

`dotnet` and `sqlcmd` absent. No SQL Server listener on 1433. SDK host DNS resolution fails. No actual DDL/DML, live AppColumns Save, browser Designer Final Save, native generation or target build performed. No generated Designation files claimed. See `batch04-evidence/designation-manual-flow-checks.txt`.
