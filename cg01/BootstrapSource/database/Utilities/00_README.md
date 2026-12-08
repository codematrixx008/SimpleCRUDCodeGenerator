# Fresh database setup — execution order

Target: SQL Server 2019 or later, database compatibility level 150. No migration or upgrade scripts, no PowerShell, no automatic creation of business users. Always select a new empty database; never execute the combined script against an existing or partially installed database. Stop on any error.

## Required: run in this order

| Step | File / action | Purpose |
|---|---|---|
| 00 | Create a new empty database in SSMS; set Compatibility Level to SQL Server 2019 (150) | Select the intended database in the SSMS database dropdown. |
| 01 | `Combined_Setup.sql` | Creates the complete schema, reference and application metadata, and ADMIN role. Includes preflight and final verification. Use Query > SQLCMD Mode. |
| 02 | `Initialize_Administrator.sql` | Creates the first standalone ADMIN account and assigns the ADMIN role. Run before creating Employees. Use a unique Identity-compatible password hash for production; the bundled hash is for isolated testing only. |
| 03 | `Verify_Fresh_Administrator.sql` | Read-only check: one standalone activated system administrator with the ADMIN role. The combined setup separately verifies zero Employees. |
| 04 | Configure API connection string, then start API and React | Confirm `/api/health`, `/api/ready`, then ADMIN login. |

Run steps 01–03 one at a time in the same selected database, checking results before continuing. Step 01 requires SQLCMD mode because of `:ON ERROR EXIT`; steps 02–03 also work in regular SSMS query mode. If setup fails, investigate and use a different new empty database; do not rerun against a partial installation. No database name or credentials are embedded in the required setup scripts.

## Optional: isolated development/test database only

Do **not** execute these for a new real company. They are not part of Combined Setup.

| Step | File | Purpose |
|---|---|---|
| D01 | `OptionalDemo/01_Install_Optional_Demo_Data.sql` | After successful step 03, create sample masters, two Employees, related records and pending Employee-linked accounts. Rejects a populated employee database. |
| D02 | `OptionalDemo/02_Activate_Demo_Users.sql` | Activate the demo accounts using the documented shared test credential. Set `@ActivatePendingUsers = 1` for accounts created by D01; choose `@EmployeeCode = N'ALL'` for both, or specify one demo Employee Code. Never run in production. |

No business Role assignment is implicit for demo accounts; create/assign business roles through the application if needed. Do not rerun D01; its fresh-data guard is intentional.

## Build only (do not run as post-setup SQL)

- `BuildCombinedSql.bat`: Windows batch wrapper; requires Node.js; regenerates Combined_Setup.sql without connecting to the database.
- `BuildSequence.json`: ordered canonical source folder manifest.
- `BuildSupport/Preflight.sql`: internal SQLCMD preflight embedded in Combined_Setup.sql. Never a separate mandatory execution step.
- `database/Verification/*.sql`: embedded in the combined script; these are fresh-install checks, not post-bootstrap checks.

After editing canonical SQL definitions, run the BAT or `node scripts/rebuild-combined.mjs` from the repository root. The generated combined script is included, so rebuilding is not required for a normal installation.

`Users` is independent of Employees. `Employee.UserId` is the optional FK to `Users.UserId`; no deferred Users-to-Employee FK exists. The change is included in canonical CREATE scripts and the generated combined SQL. Do not apply this package to an existing database.

## Verification limits

The 1 December issue-resolution continuation executes current Combined SQL, administrator initialization/verification and all 32 .NET smoke suites against isolated SQL Server2019 compatibility level 150. Earlier source-only reports remain historical. Complete production/runtime acceptance remains open; see docs/verification/issue-resolution-20261201/. Historical upgrade-oriented test harnesses and reports are retained for reference, not supported as installation instructions.

### Related-record owner registration

`Views/RelatedEntityOwners.sql` is included automatically by the existing Views build phase, before stored procedures. `Verification/RelatedOwnerFreshSetup.sql` verifies registration and the direct Employee–Phone FK in the fresh database. No additional post-install command is required. Keep the original ADMIN and optional demo execution order unchanged. See `docs/architecture/Reusable_Module_Generator_Integration.md` for extending the static registration.

### Notification module independence

The canonical fresh schema includes `AppNotifications.RelatedEntityTypeId`, `RelatedEntityId` and `RelatedEntityName`. These are optional display snapshots; no business table foreign key is required. The original setup order (Combined SQL, administrator initialization, administrator verification, optional demo) is unchanged. Notification module locks use the API's registered `Notifications:ModuleRoutes` and require a nonempty scope for `ModuleWriteLock`; do not insert arbitrary notification records directly. The HRMS configuration registers Employee audiences separately. No existing-database migration is provided. See `docs/architecture/Notification_Independence_ImplementationReport.md` for source changes and outstanding runtime acceptance.

### Application logging independence

Configure the required `Application:Code` and `Application:Name` before starting the API. Fresh SQL includes the application-scoped `USP_ApplicationLogs_Purge` parameter; no upgrade or backfill is provided. Existing setup order is unchanged. Retention uses the `--purge-logs` maintenance command, not an automatic scheduler. See `docs/logging/Application_Identity_and_Logging_Guide.md`.

### App Choices usage validation

`StoredProcedures/USP_AppChoice_IsUsed.sql` is automatically included in the existing StoredProcedures build phase; final inventory checks its presence. No extra installation step or migration is required. For this HRMS database it checks the existing Employee and nondeleted Documents references. For a different application, maintain the same procedure contract with the appropriate reference checks; the planned metadata-driven implementation is not included yet. See `docs/app-choices/AppChoice_Usage_Validation_Guide.md`.

## Database ownership standardization

All application procedures now use `USP_`. The manifest classifies canonical SQL files in the existing folders. The builder checks coverage, headers, procedure names and Base hashes before building. See `DatabaseObjectCatalog.md` and `../../docs/architecture/database-standardization/Implementation.md`. This is the full SmartOffice setup; Base-only composition and native runtime verification remain pending for this revision.
