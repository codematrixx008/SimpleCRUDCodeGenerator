# MPM-V1 — partial source implementation checkpoint (2026-12-09)

**NOT a completed MPM-V1 release. Do not install the new migration in the owner's live database or replace a working release with this checkpoint.** D01–D12 were approved; the owner subsequently authorized continued source implementation with native verification separate. The FLP-V1 source archive is the parent. The original Real Project and all BootstrapSource files are unchanged.

## Implemented source slice

- Additive AppCrudModules registry DDL and nullable composite-FK AppPages.CrudModuleID. The DDL is NOT executed. No existing Page is automatically migrated, and no module policy or identity is invented. Registry entries must be reviewed and provisioned before use.
- ModuleIdentity, ModuleContract, versioned operation-specific column allowlists and independent PagePresentation identity. Contract hash uses sorted column metadata and normalized policy, independent of Page layout. This conservatively includes all AppColumns facts; presentation-only column changes can still invalidate the contract.
- Read bindings in list/catalog/document projections, and capture module identities within the same serializable generation snapshot. Keep unbound legacy documents compatible by omitting null association from JSON.
- Resolve an explicit reviewed association or reuse an already registered default for a new Main Page during Final Save. Verify registered active module/table and policy; persist the association in the existing atomic transaction before readback. Existing unmapped designs remain unmapped until explicit selection. Existing bound associations cannot be reassigned or deleted in this checkpoint.
- Designer API and inspector for selecting reviewed existing module variants, plus serializer/deserializer roundtrip. Creation of a new registry entry and reviewed mapping workflow are not implemented. The inspector does not create module contracts.
- Template scope classification and a deterministic **path-only** planner for 15 shared and eight Page templates. It checks page/module identity conflicts, contract fingerprints, GridID/TabID uniqueness and case-insensitive path collision. It records committed input membership, not published membership. This is not generated code.
- Canonical generation captures and validates registered bindings, then deliberately stops before rendering/publication. Compatibility FormSchemaReadRepository rejects registered pages too. This is a temporary fail-closed protection until the actual shared renderer, integration and ownership lifecycle exist. Existing legacy generation behavior is not replaced. The original Department/Department2 generation conflict is therefore **not yet fixed**.

## Sequential status and work remaining

| Phase | State | Remaining |
|---|---|---|
| MPM-01 | Audit and baseline integrity verified; native gate pending | actual local metadata and native reproducer, complete transitive review |
| MPM-02 | Partial source implementation | integrate completed model throughout generation; migration/contract native verification, mapping workflow and actual policy review |
| MPM-03 | Partial source implementation | registry creation, explicit reviewed legacy mapping, reassignment, real Final Save All/reload and UI tests |
| MPM-04 | Not implemented | shared backend code emission and physical table mapping |
| MPM-05 | Not implemented | shared frontend model/API/provider/query/service and cross-grid invalidation |
| MPM-06 | Path planning only | independent page templates/tokens, navigation and layout emission |
| MPM-07 | Policy metadata validation only | end-to-end presence-aware insert/update, authorization and business validation |
| MPM-08 | Path planning/guards only | integration, dependencies, module/page registrations and valid conflict resolution |
| MPM-09 | Not implemented | ownership, incremental compare, safe retirement, publication and rollback |
| MPM-10 | Offline checks only | native backend, SQL, frontend, browser and generated target acceptance |
| MPM-11 | Partial checkpoint documentation only | complete locked architecture, final release and full acceptance |

## Verification evidence

Eleven existing/new Node/Python script runs plus one MPM identity source oracle passed (see `MPM_HANDOFF/evidence`). The TypeScript module binding, Designer, MDW, DGL, DRD and DLS model checks execute actual compiled TypeScript with fixtures, not SQL. Generic Designer connectivity checks transpile 169 TS/TSX files, not a full project type-check. The FLP contract and identity inventory Python tests are source checks/independent oracles. The native C# fixture `dotnet run --project tests/CodeGenerator.Generation.Tests -- . --mpm-identity` was attempted and failed before compilation (`dotnet: command not found`). Native C# compilation, SQL migration/transactions, browser and generated CRUD tests remain unverified. No DB script executed. Do not interpret planned 23/31/39 paths as rendered output.

## Next work

Continue from this checkpoint with D01–D12 and the original approved blueprint, beginning at unfinished MPM-02/03 tasks. Use real registered metadata to review module write policies. Do not remove the MPM renderer guard until the canonical renderer, registration and ownership flow are integrated and genuine conflicts still block. No additional phase-wise owner approval is required inside the approved scope. Mandatory native acceptance remains pending. Do not modify BootstrapSource or the original Real Project.
