# Batch 03 — generic controls source checkpoint

## Scope
Continue the one cumulative generator from the verified Batch02 archive and the offline Designer projection. Basic working form CRUD and list GridId load are the acceptance target; exact authored Employee workflow replication is not required. No new module-specific generator. AR02 and applied target remain untouched.

## Source implementation
| Group | Change | Status |
|---|---|---|
| E-A | `ExactNumberMetadata.cs`, normalized model/builder, `WritePolicyMetadata`, form schema/control and backend DTO/input token builders, RequestReader template | Explicit non-key BIGINT and DECIMAL/NUMERIC string wire, typed long/decimal storage, preparse lexical precision/scale and CLR range; existing exact input control; percent display flag. Native acceptance pending. |
| E-C | `FormSchemaMetadata`, `ReactTokenBuilder`, model review note | Nullable boolean RAD using exactly three enabled explicit string option keys, generic adapter emits real true/false/null, no change to shared controls. |
| E-E | `FormSchemaMetadata`, `DetailFormTokenBuilder`, `BackendInputTokenBuilder` | Source-free creatable text CMB with retained current option; JSON object/array editor using existing JSE textarea and backend validation; existing RTE sanitizer retained. |
| E-F | Review-only metadata supplement for existing ColumnId 83751 | Physical NVARCHAR(100) and literal empty default from DDL; existing Skill array logic unchanged. Native generation pending. |
| E-B | Date, time, local datetime | Still pending; meeting pair SQL constraint and typed SQL parameter conversion need explicit contract. |
| E-D | Numeric lookup/AppChoices and cascade | Still pending; actual source adapters and membership validation must be preserved; no inferred FK/active policy. |
| E-G | RowVersion and integration | Still pending; no fabricated missing IDs or bypassed concurrency. |

## Metadata
`tests/fixtures/ar02-reverse/employee-basic-control-supplement.json` records eight reviewed existing ColumnIds, DDL-derived storage facts, and tri-state radio option encoding. Not a production seed, SQL script, committed snapshot, or runnable complete native fixture. Reference seed BIGINT DataType text must be explicitly corrected to integer storage metadata (string wire remains). Currency format binding is still pending; percentage is the stored exact value, not a guessed divide/multiply conversion.

## Focused checks
See `batch03-evidence/generic-control-checks.txt`. Executed actual emitted radio adapter via TypeScript compile and Node; independent expected-behavior numeric and JSON oracle (22 cases); metadata supplement checks; existing Skill and backend source guards/oracles; geometry checks; actual offline Designer two-round-trip test. No C# compilation, native Scriban rendering, generated project build, live SQL/API or browser verification. `dotnet` is absent. Existing D056/D057 review notes block Apply.

## Next work
Complete E-B, E-D and E-G with committed metadata contracts, preserve advanced authored Employee, convert supplement into reviewed isolated fixture with genuine/allocated identities, then native render/compile Skill and Employee, basic CRUD/grid acceptance and generic new module test. Do not apply reduced draft to the existing authored Employee page or execute generated SQL automatically.
