# M01 — Approved AppColumns SQL properties

## Goal
Preserve the existing App Columns editor and metadata save workflow. Add SQL facts directly to AppColumns, distinct from UI validation. Fresh generation continues to read only application metadata; no business schema lookup or fallback. This is an extension of Phase 01, not a complete CRUD or SQL generator.

## Install in this order
1. Back up the common database. Use an isolated development clone. Stop the Code Generator API while changing its schema.
2. Manually execute `database/61_AppColumns_Sql_Properties.sql` in the common database (after existing metadata schema scripts). It is additive, transactional, and checks each metadata column before adding it. It leaves all existing values NULL. It is not embedded or called from startup. Do not execute on a production database without review.
3. Build the API and React app using .NET 8 SDK and the existing npm dependencies. Start the existing Code Generator with local metadata writes enabled using its documented configuration. Older databases without the migration will fail updated AppColumns queries until upgraded.
4. In the existing React application open AppTables -> select a table -> Columns (or AppColumns directly). Use Show all columns to see hidden keys/technical fields. Edit a column -> General -> SQL Properties. No Designer canvas changes. Save Draft remains local; Final Save uses the existing `PUT /api/appTables/{tableId}/columns`. Reload to confirm persisted values. Add any real technical column as a registered AppColumn first; use its actual ColumnId.
5. Run the Phase 01 fixture and DB preview in START_HERE.md. Generated output remains staging-only. Do not apply it to the real project.

## Schema
| AppColumns column | SQL type | Purpose |
|---|---|---|
| SqlDataType | nvarchar(32) NULL | Explicit SQL type, separate from existing logical DataType |
| SqlIsNullable | bit NULL | TRUE permits NULL, FALSE is NOT NULL, NULL not set |
| SqlIsIdentity | bit NULL | Database-generated identity flag |
| SqlDefaultExpression | nvarchar(2000) NULL | User-entered SQL default expression, stored only |
| SqlIsComputed | bit NULL | Computed field flag |
| SqlComputedExpression | nvarchar(2000) NULL | User-entered computed expression, stored only |
| SqlIsRowVersion | bit NULL | Explicit standard concurrency field |
| SqlScale | int NULL | Numeric scale or fractional temporal precision where applicable |

Existing Length and Precision remain unchanged. Identity seed/increment, computed PERSISTED and advanced constraints are not modeled yet. Missing or nonstandard contracts must be reviewed before SQL template generation. NULL expressions are not proof of absence of a physical default on legacy records. Do not guess or discover from system catalogs. The exact SQL type choices are a limited standard set aligned to the existing logical data types; BIGINT remains deferred for model output until its wire contract is approved. Standard RowVersion uses existing logical text (base64 JSON wire), explicit SQL type rowversion and explicit RowVersion Yes; SQL Nullable should be No. Other binary or nonstandard types are not silently inferred.

## Example (illustrative, not a backfill)
| Column | Existing logical DataType | SQL Data Type | Allow SQL NULL | Identity | Computed | RowVersion | Default expression |
|---|---|---|---|---|---|---|---|
| Id | integer | int | No | Yes | No | No | blank |
| Name | text | nvarchar | No | No | No | No | blank |
| Description | text | nvarchar | Yes | No | No | No | blank |
| IsActive | boolean | bit | No | No | No | No | (1) |
| RowVersion | text | rowversion | No | No | No | Yes | blank |

UI Required remains independent of SQL nullability. Existing flags use three-state selects (Not set/Yes/No) for SQL metadata. Existing metadata concurrency uses original-vs-value comparison and the same transaction. New properties are included in inserts, updates and read-back. Old drafts hydrate only absent SQL keys from currently loaded metadata; explicit false/zero/null survive. Default/computed expressions are never evaluated, executed or interpolated into SQL in Phase 01; later SQL generation must validate/review them. SQL validation rejects incompatible logical/SQL types, nullable primary keys, incompatible identity/computed/RowVersion flags, invalid scale and multiple identity or RowVersion declarations per table.

## Focused acceptance
- Offline: `npm run test:sql-column-properties` and `npm run test:metadata`, `npm run test:validation`, `npm run test:column-properties` (requires TypeScript). `python docs/CG-Rebuild-V1/verify_static.py`.
- Native: `dotnet build Server/CodeGenerator.Api.csproj`; `dotnet run --project tests/CodeGenerator.Rebuild.Phase01 -- --fixture Server`.
- Live isolated SQL/browser: execute migration twice; inspect SQL Properties in General; change explicit values; Save Draft/reopen; Final Save/reload; ensure UI Required stays independent. Test invalid nullable PK and conflicting identity/RowVersion metadata; verify 400 and no partial persistence. Preview generation from a newly saved standard page; explicit NOT NULL maps to non-nullable C#/TS type, identity/computed/RowVersion excluded from editable write candidates, registered RowVersion included in entity (byte[]/string); unknown non-key nullability remains nullable with review note. Existing layout Save/Load, static modules and old workspace unaffected. These live checks have not been executed in this environment.

## Scope boundary
Legacy AppTables/AppColumns registration still validates physical existence and Standard Grid eligibility using existing catalog queries; not part of fresh code generation and not rewritten in this task. Existing Designer prerequisites and old generation engine also remain untouched. No new production generator entry point, no business table DDL, no SQL output templates, no automatic SQL, no target workspace writes, no Base source repack changes. The initial two templates remain the only fresh source implementations (2/23).
