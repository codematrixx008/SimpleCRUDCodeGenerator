# Phase 04 — B08/B09 legacy capability audit and implementation plan

Baseline: verified cumulative Phase04_R09 ZIP (5,347 files) against working tree before edits; originals backed up under `cg_checkpoints/r09_before_b08_b09/originals` outside source. Scope: only standard scalar input/read/rule generation and related B03/preview integration. B05/B07 are held by the user. No SQL, target writes, application framework changes or ZIP.

## A. Actual legacy sources and capability decisions

All AC01 paths below are relative to `Server/Templates/SmartOffice/Skeleton/HRMS-AC01/files/server/ptsOffice.Api/`. Legacy generator paths relative to project root. Reuse means use the already-existing target API, not generate its framework source.

| ID | Exact source / method | Legacy capability | Decision / fresh implementation |
|---|---|---|---|
| W01 | `Server/Templates/SmartOffice/CSharp/Modules/StandardMetadata/Reader.sbn` | Strict JSON -> typed command | Adapt to existing fresh B03 command shapes; reuse shared shape reader |
| W02 | `Infrastructure/Http/Validation/MasterDataJsonReader.cs` constructor/State | Object, ordinal case, duplicate/unknown property detection | Reuse unchanged with distinct Create/Patch allowlists |
| W03 | `Shared/Application/FieldChange.cs` | Missing vs specified, including explicit null | Reuse; adapt fresh B03 to `FieldChange<T?>` for all scalars |
| W04 | `StandardMetadata/Reader.sbn` ReadValue<T> | Typed scalar token parsing | Adopt strict System.Text.Json default; reject non-finite floats; no numeric strings/coercion |
| W05 | `Modules/Departments/Infrastructure/DepartmentHttpRequestReader.cs` Create/Patch | Per-field token errors and delayed structure issues | Adapt; convert shared issue to existing B03 module issue |
| W06 | `Modules/Departments/Infrastructure/DepartmentHttpRequestReader.cs` version | Read expected revision separately | Adopt from explicit registered wire name; only PATCH; missing/wrong kind -> null for service precedence |
| W07 | `Modules/Departments/Services/DepartmentWriteRules.cs` Create/Patch | Full scalar write record; merge current values with specified changes | Adopt existing B02 full-value record; no service or SQL logic |
| W08 | `Shared/Application/MasterDataInputs.cs` ThrowIfInvalid/Validate/Fail | Deferred ordered errors and annotation validation | Reuse unchanged, stable ColumnId order; do not promise identical historical error strings/order |
| W09 | `Server/Templating/StandardBackendContext.cs` Values | Required/length/email/url | Adapt using saved AppColumns and supported schema; explicit SQL nullable separate from UI required |
| W10 | same Values numeric bounds | Min/Max, range/nonnegative rules | Adapt simple validated Min/Max only; advanced validation JSON deferred |
| W11 | same Map precision/scale | Physical storage bounds, exact decimal wire | Adapt explicitly registered decimal/numeric precision <=28 and scale, reject rounding; broader exact numeric deferred |
| W12 | same AppendStaticOptionRule | Membership of registered options | Adopt scalar text/integer options from supported schema; no dynamic DB queries |
| W13 | `Infrastructure/Text/PhoneNumberText.cs` Normalize | Phone normalization | Reuse conditional target helper; native test pending |
| W14 | `Infrastructure/Text/RichTextSanitizer.cs` Sanitize | Rich-text sanitization | Reuse conditional target helper; native test pending |
| W15 | `Server/CodeGeneration/Metadata/FormInitialValues.cs` TryLiteral (R09) | Safe explicit bit, integral, quoted text defaults | Reuse; omitted only, never overwrite supplied false/zero/null. Reject omitted unreviewed default instead of inventing a value |
| W16 | legacy `StandardBackendContext.cs` AppendDateBounds/Map | Temporal format and conversion rules | Preserve; old physical facts forbidden, reject non-null temporal writes in preview pending approved UTC/storage conversion |
| W17 | same AppendValidationRules/AppendEqualityRule | Advanced validation JSON, regex, field equality, custom rules | Preserve; not generated in this scalar slice, current R09 unsupported schema eligibility applies |
| W18 | same Map/Values | JSON-backed collections, GUID, exact number, physical column discovery | Preserve; no new support or system catalog reads |
| W19 | `Modules/States/Infrastructure/StateHttpRequestReader.cs` ParentId | Relationship-specific positive ID checks | Preserve; not assume relationships from numeric types |
| W20 | `Modules/Departments/Services/DepartmentService.cs` PatchAsync | Lock/load/version before rule validation; transaction and persistence | ON HOLD with B07/B05; no generated service/transaction/DB comparison |
| W21 | `Modules/Departments/Models/Requests/DepartmentRequests.cs` | Typed commands independent of HTTP | Adapt fresh nullable scalar commands; reconcile exact target service contract after new real project |
| W22 | `Server/Templates/SmartOffice/CSharp/Modules/StandardMetadata/WriteRules.sbn` | Presence-aware SQL writes using changed-value record | Preserve that alternate contract; fresh B02 full-write record is intentionally retained. Do not silently change repository/service interface. |

The legacy StandardBackendContext reads physical SQL facts; it is a reference only and not used by the fresh engine. No new metadata tables or SQL migration. No arbitrary SQL default expression execution. Current validation is based on existing FormCandidate eligibility, not a final server-side authorization policy.

## B. File-wise sequential implementation

| ID | File / task | Decision |
|---|---|---|
| I01 | R09 ZIP CRC and every file hash | Match current working tree before editing |
| I02 | Audit W01–W22 | Retain source paths, hashes, adopted/deferred capabilities |
| I03 | `BackendTokenBuilder.cs`, B03 | Nullable presence-aware types, Required/StringLength/Email/Url annotations |
| I04 | `BackendInputTokenBuilder.cs` | One stable ordered writable-field projection; generate reader/default/merge/validation tokens |
| I05 | `RequestReader.sbn` B09 | Separate create and patch allowlists, strict typed tokens, deferred errors, no rowVersion on create |
| I06 | `WriteRules.sbn` B08 | Validate merged values via shared annotation helper, bounds, options and explicit nullability; no DB I/O |
| I07 | `GenerationMetadataBuilder.cs` | Review notes for unknown nullability, dynamic membership, temporal/default/storage policies |
| I08 | `ModuleCodeGenerator.cs`, `TemplateCatalog.cs` | Register both once; 21 source templates; B05/B07 absent |
| I09 | `StagingFileWriter.cs`, `FreshModelPreviewDialog.tsx` | Preview label and manifest only; Apply remains disabled |
| I10 | `tests/CodeGenerator.Rebuild.Phase01/Program.cs`, `BackendInputChecks.cs` | Extend native suite to compile and exercise actual generated inputs/rules with unchanged AC01 shared code |
| I11 | `scripts/test-rebuild-backend-input.py` | Source guards and independently implemented acceptance oracle (not actual generated execution) |
| I12 | Existing 21-file tree, R09, R05, Designer, metadata regression | Run offline tests, report exact status |
| I13 | Tracker, deferred register, start/verification/manifest | Update; preserve old failures and checks; no ZIP |

## C. Acceptance gates

- Strict object shape, unknown/duplicate/case mismatch, invalid scalar kind, integer overflow, finite floating numbers; protected/hidden/read-only keys rejected.
- Missing vs null vs false vs zero; nullable numeric null retained; nonnullable explicit null rejected. Unknown SQL nullability fails closed for null. No invented default; literal only if missing; nonliteral omitted create produces review error even if nullable.
- UI Required and SQL NOT NULL distinct, string length/email/url, Min/Max and declared decimal precision/scale, static option membership. Existing phone/rich-text helpers are conditional. No advanced cross-field, relationship, DB-dependent or temporal conversion policy silently inferred.
- PATCH uses current DTO only for absent fields. Validate merged full-write record; not the alternative legacy FieldChange record. RowVersion registered wire name accepted PATCH only, missing/invalid revision deferred to held service.
- Native actual C#/Scriban fixture, compile and run, then real API/service integration after updated project. Recheck controller, B02/B03/B04/B06 against new B05/B07 before Apply. Existing module-specific failure order/messages are not asserted equivalent.

## D. Source provenance SHA-256

- `Server/Templates/SmartOffice/CSharp/Modules/StandardMetadata/Reader.sbn` — `4a608b26acd0e94969baa02336d2a16f9c85711f5fbd9e7324774b89b8b0f48b`
- `Server/Templates/SmartOffice/CSharp/Modules/StandardMetadata/WriteRules.sbn` — `0658043278a14ac3a46ee9a83f249b513b3b84860a24e771f1b10177bc444020`
- `Server/Templating/StandardBackendContext.cs` — `573a544ee5b357809662e76fe8c56b048a75d7b485ac5d22ffbdaf49a911b648`
- `Server/Templates/SmartOffice/Skeleton/HRMS-AC01/files/server/ptsOffice.Api/Shared/Application/FieldChange.cs` — `a7083f61cf4945343aaaaa143480a46c516d6ac8ac2d1d781c3b14c6bdba8b19`
- `Server/Templates/SmartOffice/Skeleton/HRMS-AC01/files/server/ptsOffice.Api/Shared/Application/MasterDataInputs.cs` — `b3c1e2bb88f05b9ef01f2877a3058f64758d07d9c9702bfd27948cbbee38121e`
- `Server/Templates/SmartOffice/Skeleton/HRMS-AC01/files/server/ptsOffice.Api/Infrastructure/Http/Validation/MasterDataJsonReader.cs` — `d4f76c862aec67445e595b95899ae758cb2ea9d7a71d497b24a46b68f054572e`
- `Server/Templates/SmartOffice/Skeleton/HRMS-AC01/files/server/ptsOffice.Api/Infrastructure/Text/PhoneNumberText.cs` — `ec6482da7308827aa3b9925a7bde85d20a6e37a05e5b43b0a1935733531039be`
- `Server/Templates/SmartOffice/Skeleton/HRMS-AC01/files/server/ptsOffice.Api/Infrastructure/Text/RichTextSanitizer.cs` — `a7d5de5d74cee4790626e5640841216d13d925a9be5337d53fc5bc2bacd4ccc1`
- `Server/Templates/SmartOffice/Skeleton/HRMS-AC01/files/server/ptsOffice.Api/Modules/Departments/Infrastructure/DepartmentHttpRequestReader.cs` — `aac98cb6082f2cb9f5555ebdb68c6b94babc349dc2fcd4e162e64941e63e72a2`
- `Server/Templates/SmartOffice/Skeleton/HRMS-AC01/files/server/ptsOffice.Api/Modules/Departments/Services/DepartmentWriteRules.cs` — `bb011b0293a5301dda53953400db0270e22a5345e236abc6599438eb90044a64`
- `Server/Templates/SmartOffice/Skeleton/HRMS-AC01/files/server/ptsOffice.Api/Modules/Departments/Services/DepartmentService.cs` — `6e46952442397ccae99ae7df37b687c3923795f443dcc6bafe847939dbf07623`
- `Server/Templates/SmartOffice/Skeleton/HRMS-AC01/files/server/ptsOffice.Api/Modules/Departments/Models/Requests/DepartmentRequests.cs` — `ac8c87022e00ecee210cfab6e7f5bba2ba33cacc562343288c89a83e3e95bd0d`
- `Server/Templates/SmartOffice/Skeleton/HRMS-AC01/files/server/ptsOffice.Api/Modules/States/Infrastructure/StateHttpRequestReader.cs` — `425b428a0be15f4795b8f45e48e26f30b39ddf786d896f20eaa37bf3a407149d`
- `Server/CodeGeneration/Metadata/FormInitialValues.cs` — `2c4cb87cde09411d60204098d72f3b0bdb7c0f9ffcd3fb516eea2b74526c15f8`
