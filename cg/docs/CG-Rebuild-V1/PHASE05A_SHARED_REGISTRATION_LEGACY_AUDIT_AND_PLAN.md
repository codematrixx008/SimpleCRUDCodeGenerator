# CG-Rebuild-V1 — Phase 05A Shared Registration legacy audit and implementation plan

Date: 2026-12-02. Status: analysis only; no generation source modified, no ZIP. Working root: phase01b_work/SmartOffice-CodeGenerator (5,356 files before this document). 21/23 template definitions verified in TemplateCatalog; B05/B07 absent. Reference: embedded HRMS-AC01 source; older generic skeleton and HRMS-Dec01 are historical, not the current production target. Original upload: SmartOffice_CodeGenerator_Latest_Project_20261202.zip. Latest real repository supplied by user in future must be revalidated. This is a bounded source audit, not proof of live registration or complete production readiness.

## 1. Executive findings and locked boundaries
- User remembers correctly: legacy registration was composed with module generation. Two historical mechanisms coexist, not two mechanisms to implement. Older generic skeleton consumes generatedSidebarItems and registerGeneratedOptionActions from client/src/app/generated/modules.ts and AddGeneratedBusinessModules from server/ptsOffice.Api/Generated/GeneratedModuleRegistration.cs. ModuleArtifactService.Register and SimpleModuleProjectRegistration.Add build these companions with dependency gates; old split repository DI aliases differ from AC01.
- Current AC01 path: WorkspaceGenerationSource.RenderStandardModuleAsync calls StandardModuleWorkspaceIntegration.Compose after module rendering. Compose emits eight application-level patches and optionally later SQL via SqlProjectIntegration. It uses legacy resolved contract, manifest ancestor and host hashes; do not invoke old physical-catalog generation pipeline to get registration.
- AC01 sidebarMenu.ts is the application composition root: import module and add one item. initializeFramework.ts calls composeSidebarMenu then configureModules/configureWorkspaces. appRouteRegistry derives URL aliases and child routes from registered modules/workspaces. R02 module.ts contains lazy list/detail loaders and R13 record adapter; RTK injectEndpoints in R12 uses existing appApi. No manual route switch, App.tsx rewrite or duplicate registry.
- Current fresh ModuleCodeGenerator.RenderAsync renders 21 file definitions; GenerateSnapshotWithFilesAsync stages them; FreshModelPreviewController compares files using WorkspaceModelPreview.Compare. There is no fresh shared composition call. Workspace preview is read-only; all activation/apply blocked. Existing legacy WorkspacePreviewService and apply stack are reusable in Phase06 only.
- Existing Department is already registered in sidebar, grid catalog and Program.cs. For existing modules equal semantic declarations should be reused, not added or owned silently. Legacy Compose rejects unowned directories and authored registrations; preserve those safeguards for new modules, but allow non-writing comparison of existing reference module and distinguish equivalent declarations from conflict.
- No module-specific registration config, no sys catalog reading, no new metadata table by assumption, no framework copy/rewrite, no database script execution. App metadata is authoritative for identity. Selected target source is read only for host compatibility, existing declarations and comparison, never as substitute for metadata. B05 Repository/B07 Service on hold; no active new DI or installation while dependencies are incomplete. No automatic permissions, export access or lookup registrations. Static modules and framework preserved.

## 2. Capability register (38 audited items)
ADOPT = reuse verified contract; ADAPT = reuse technique with fresh contracts; PRESERVE = retain reference/source, not activate; DEFER/HOLD = prerequisite or decision needed. Entries state planned dispositions, not implementation status. AC01 abbreviated paths are under the embedded files root; legacy service filenames under Server/Generation/Services unless otherwise specified.

| ID | Capability | Actual source / member | Disposition | Fresh design / restriction |
|---|---|---|---|---|
| S01 | Module+registration same run | ModuleArtifactService.cs: Register / InstalledModules; WorkspaceGenerationSource.cs: RenderStandardModuleAsync | ADAPT | Compose after module render in same fresh run, before staging; never call legacy physical-metadata resolver. |
| S02 | Legacy generated companion React registry | SimpleModuleProjectRegistration.cs: Add; React/Registration/generated-modules.ts.sbn | PRESERVE | Old skeleton consumes generatedSidebarItems; AC01 does not. Do not create duplicate companion. |
| S03 | Legacy generated companion DI registry | SimpleModuleProjectRegistration.cs: Add; CSharp/Registration/generated-modules.cs.sbn | PRESERVE | Old skeleton invokes AddGeneratedBusinessModules; AC01 direct Program.cs DI is authoritative. |
| S04 | Complete-install gate per language | ModuleArtifactService.cs: InstalledModules / Register | ADAPT | Gate against rendered artifacts and verified compatible target dependencies; no incomplete module activation. |
| S05 | Sidebar import + menu entry | StandardModuleWorkspaceIntegration.cs: Compose index 0 | ADAPT | Use AC01 sidebarMenu.ts exact import/item; reuse existing Department entry; preserve labelKey/title/icon/order. |
| S06 | Hidden module remains registered | AC01 app/config/sidebarMenu.ts; modules.ts; workspaces.ts; composeSidebarMenu.ts | ADAPT | Map existing ShowInMenu semantics after verifying locked all-pages decision; visible:false retains routes. No hidden workspace auto-removal. |
| S07 | Related workspace placement and context policy | AC01 app/config/composeSidebarMenu.ts | PRESERVE | No related modules/context relationship design now. |
| S08 | Automatic route registration | AC01 framework/navigation/router/appRouteRegistry.ts; initializeFramework.ts | ADOPT | R02 module.ts + existing host composition; no router switch or App.tsx patch. |
| S09 | Lazy record adapter and pages | R02 Module.sbn; R13 Route.sbn; AC01 departments/module.ts | ADOPT | R13 loads RTK record endpoint; retain lazy page loader; cross-check actual endpoint and PK. |
| S10 | Module and route collision checks | AC01 framework/registry/moduleRegistry.ts: validateHostModules | ADAPT | Validate module key, route alias, context key, component identity and 100-ID block; use actual declarations and runtime tests. |
| S11 | Tab identity scan | StandardModuleWorkspaceIntegration.cs: Compose hostDependencies | ADAPT | Use bounded safe source reads, structural validation where possible; regex alone misses forms. Check actual target plus committed metadata. |
| S12 | Central GridId runtime catalog | StandardModuleWorkspaceIntegration.cs: Compose index 1 | ADAPT | Add/reuse entityList: saved GridId in application-grid-ids.mjs; collision blocks; no new ID allocation. |
| S13 | Central GridId type catalog | StandardModuleWorkspaceIntegration.cs: Compose index 2 | ADAPT | Pair .d.mts with runtime file; never one-sided change; same key/ID must be reused. |
| S14 | Module-local gridIds alternative | Dec01StandardModuleRegistration.cs: Add | PRESERVE | Independent pack used local gridIds.ts; not another registry in AC01. |
| S15 | Grid consumers and invalidation | R02 Module.sbn; R06 ListPage.sbn; R12 Queries.sbn | ADAPT | Currently numeric grid tokens; align with central constant as AC01 does, keep metadata authoritative. Review import depth; no invented grid IDs. |
| S16 | RTK endpoint registration | R12 Queries.sbn; AC01 framework/state/store.ts | ADOPT | appApi.injectEndpoints + lazy imports already available; no new reducer/middleware registry. Endpoint name collision check. |
| S17 | Controller discovery | AC01 Program.cs AddControllers/MapControllers; B01 Controller.sbn | ADOPT | Attribute routes auto-discovered; no per-controller registration; check duplicate API route and DI. |
| S18 | Scoped DI registration | StandardModuleWorkspaceIntegration.cs: Compose index 3; AC01 Program.cs | ADAPT/HOLD | Exact current flat namespace IRepository/Repository and IService/Service; verify implementation contracts, not merely file existence. B05/B07 held, no new active DI. |
| S19 | Old split query/write repository aliases | ModuleArtifactService.cs: Register; SimpleModuleProjectRegistration.cs | PRESERVE | Old IQueries/IWriteRepository aliases to shared concrete instance differ from current unified interface. Review only when updated real project supplied. |
| S20 | Lookup option action registration | generated-modules.ts.sbn; AC01 AppOptionActions.tsx | PRESERVE | Explicit accepts predicate and registered popup; no fabricated SearchPopup or auto-lookup grant. |
| S21 | Manage popup context policy | AC01 AppOptionActions.tsx: entity / parent / registry.register | PRESERVE | Lookup and manage separate, source/parent validation; retain existing Department/State/City entries; deferred generation. |
| S22 | Translation additive merge | GeneratedOperationMessages.cs: Extend | ADAPT | Preserve exact authored translations; legacy only adds PartialDeleteUnconfirmed. Audit fresh message usage; page label keys and en/hi require approved values, no guessed Hindi translation. |
| S23 | Module structure audit growth | GeneratedModuleAudit.cs: Extend | ADAPT | Pinned baseline checks retain 15 primary modules; replace fixed count only with reviewed additive registration checks. Existing authored script changes block; no weakened assertion. |
| S24 | Repository architecture audit growth | GeneratedRepositoryAudit.cs: Extend | ADAPT/HOLD | Retain 30 reference port identities; review full smoke and new repository contracts after B05/B07; no fake compiled acceptance. |
| S25 | Exact controlled region patch | StandardModuleWorkspaceIntegration.cs: Patch | ADAPT | Unique anchors, paired module markers, ancestor compare, collision guards; preserve unrelated bytes. Existing authored equal entry is no-op, not collision or silent ownership adoption. |
| S26 | Unowned occupied module protection | StandardModuleWorkspaceIntegration.cs: Compose | ADAPT | Existing old code rejects unowned directory. Department pilot must compare without claim/adoption; new unowned mismatch blocks activation. Distinguish preview vs apply. |
| S27 | Path policy and symbol dependencies | ArtifactRegistry.cs; SymbolRegistry.cs; DependencyGraph; WorkspacePathValidator.cs | ADOPT/ADAPT | Reuse path/allowlist and dependency checks; stable semantic artifact IDs, no index renumbering; constrain source patch destinations. |
| S28 | Host fingerprint / stale guard | WorkspacePreviewService.cs; StandardModuleWorkspaceIntegration.cs: Compose | ADAPT | Capture original and dependency hashes, active workspace revision and metadata revision; recheck before preview/apply, not just selected workspace. |
| S29 | Exact patch vs free-form merge | WorkspacePreviewService.cs: ResolveAsync; ThreeWayComparisonService.cs | ADOPT LATER | Shared patches controlled; no arbitrary merge. Reuse existing three-way conflict semantics for owned module files in Phase06. |
| S30 | Atomic apply, backup, rollback | WorkspaceChangeApplyService.cs; WorkspaceBackupService.cs; WorkspaceTransactionJournal.cs; WorkspaceRollbackService.cs | PRESERVE/PH06 | Reuse existing state/transaction pipeline; no second apply mechanism; phase05A read-only. |
| S31 | Generated artifact retirement | GeneratedArtifactRetirement.cs: Inspect | PRESERVE/PH06 | Only explicit safely owned obsolete artifacts; partial template list or hidden page is not removal. |
| S32 | Server Grid Export authorization catalog | AC01 Modules/Grids/Services/GridExportCatalog.cs; GridQueryService.cs | DEFER/REVIEW | Explicit allowlist grants export; GridId alone does not grant access. Do not auto-add; compare toolbar capability and get approved metadata/policy. |
| S33 | OpenAPI operation mapping | AC01 Infrastructure/OpenApi/ApiContractOperationFilter.cs | DEFER/REVIEW | Explicit DTO/controller and PATCH RowVersion mapping, new module documentation may be incomplete. No guessed schema rewrite; updated reference review. |
| S34 | Authentication and policy | AC01 Program.cs fallback policy | ADOPT/PROTECT | Retain authenticated fallback and existing permissions; never add AllowAnonymous, infer role grants or alter policies. |
| S35 | Canonical SQL composition | SqlProjectIntegration.cs: ComposeAsync / SharedPaths | PRESERVE/PH05B | DatabaseManifest, Combined_Setup, DatabaseObjectCatalog, NavigationManifest; not part of code registration now; SQL never executed. |
| S36 | Department pinned integration review | Dec01DepartmentIntegrationReview.cs: Build/CreateFreshZip | PRESERVE | Historical exact source hash review for sidebar, popup and Program; not generic registry or whole-file overwrite. |
| S37 | Specialized feature registrations | AC01 DropdownOptionsHttpRequestReader.cs; AppOptionActions.tsx; notification/employee dependencies | PRESERVE | Do not derive lookup, notification, related context or custom search from basic CRUD. |
| S38 | Menu sort and labels | DesignerDocument.cs: DesignerPage; current GenerationMetadataBuilder.cs | ADAPT/REVIEW | ShowInMenu, SortOrder already saved but not normalized; retain existing menu order; do not use old prepend anchor to reorder; review stable new insertion/visibility policy. |

## 3. Eight actual legacy shared paths (exact list from Compose)
| ID | Path | Current AC01 behavior | Phase05A proposed disposition |
|---|---|---|---|
| P01 | client/src/app/config/sidebarMenu.ts | Existing top-level module import and item | Read/compare, propose exact narrow additions only; existing entry reuse |
| P02 | client/packages/grid-query-core/src/application-grid-ids.mjs | Runtime frozen catalog | Paired additive preview |
| P03 | client/packages/grid-query-core/src/application-grid-ids.d.mts | Type declaration | Paired additive preview |
| P04 | server/ptsOffice.Api/Program.cs | Scoped unified repo/service registrations, AddControllers/MapControllers | Existing Department review only; new DI on hold |
| P05 | client/src/app/i18n/locales/en/common.json | English keys | Only missing used keys with approved values; preserve existing |
| P06 | client/src/app/i18n/locales/hi/common.json | Hindi keys | Same policy; missing translations review |
| P07 | scripts/check-module-structure.mjs | Fixed 15-primary-module assertion | Review additive check, preserve original assertions; no blanket rewrite |
| P08 | server/tests/Architecture.RepositoryContracts.Smoke/Program.cs | Fixed 30-port assertion in legacy reference | Review and defer changes until actual new contracts complete |

Old Compose uses shared.GmgIntegration0..7 IDs, region markers // <gmg:key:import> etc, exact prior ancestor, unique insertion anchor, host dependencies and coherent installation dependencies. Its menu/grid insert after opening array/object anchor prepends entries, so do not reuse placement blindly. Its module directory check will reject unowned Department; new preview must report read-only comparison without ownership change. Existing authored registration with different ID, key, symbol or implementation must report conflict; identical registration is no-op. Unknown/differing host version or missing anchor blocks proposed patch. Do not silently overwrite. .mjs/.d.mts must be paired. The old code's eight paths are not a claim all eight need change every run. Old i18n helper only adds PartialDeleteUnconfirmed; evaluate current actual usages, do not add unused keys.

## 4. Actual Department sample (reference only)
- sidebarMenu.ts: import { departmentModule } from '../../modules/departments/module'; item key 'departments', label/labelKey 'Departments', title 'Department Management', icon Building2. Preserve authored labels/icon/order.
- module.ts exports departmentModule; routeKey departments; List/Detail child aliases list/detail; loadRecords dynamically loads department.route. Existing APPLICATION_GRID_IDS.departmentList = 1011. R02/R06/R12 fresh templates currently use numeric grid tokens rather than central constants. Proposed align to central pair, derived from saved GridId; never allocate IDs.
- Program.cs lines 214–215: AddScoped<IDepartmentRepository, DepartmentRepository>(); AddScoped<ptsOffice.Api.Modules.Departments.IDepartmentService, ptsOffice.Api.Modules.Departments.DepartmentService>(); flat namespace matches current B04/B06 declarations. Existing AddControllers and MapControllers supply attribute routes. Existing controller route api/departments. Do not duplicate calls, do not presume current B03/B08/B09 compatible with held implementations.
- Existing AppOptionActions contains lookup.department and manage.department with explicit context predicates; not generated by standard CRUD. GridExportCatalog includes 1011 explicitly; not generic grant. OpenAPI filter maps DepartmentsController to DepartmentDto/DepartmentWrite with RowVersion rule. These are distinct concerns beyond DI/menu.
- ShowInMenu/SortOrder/IsActive exist on DesignerPage but current GenerationMetadata lacks menu fields. Locked temporary all-pages menu policy should not be silently changed; preserve existing entry, document discrepancy and determine approved behavior for new entry. Existing framework supports visible:false while registered; do not disable route merely because menu hidden.

## 5. Gap register
G01 Fresh engine no selected-host composer before stage. G02 Old composer depends on legacy ResolvedModuleContract/registration registry, not fresh metadata. G03 Existing unowned reference pilot rejected by old Compose. G04 Fresh menu settings/icon/label policy incomplete; no guessed module-specific icon. G05 Grid catalog pair not consumed by R02/R06/R12; align central key while preserving GridId. G06 Legacy host ID scans/regex are incomplete structural checks; include route, context, component and endpoint identities. G07 Missing B05/B07 concrete implementation readiness. G08 Existing shared preview has only New/Modified/Unchanged and no host conflict/blocked status or dependency fingerprint; extend read-only response, retain CanApply=false. G09 i18n translation source and approved display labels not fully normalized; do not generate invented translations. G10 exact legacy pinned audits may reject updated target; preserve tests and report. G11 Explicit GridExportCatalog access is separate from grid registration. G12 OpenAPI controller-specific mapping and permissions need review. G13 Source preview/staging currently called before any shared composition; stage the final reviewed candidate set only once. G14 future Apply must not treat partial output as retirement or adopt BaseCopy silently. G15 current B03/B08/B09 changes require actual Service/Repository integration acceptance. G16 historical Dec01 source guard fails before lifecycle assertions (see evidence); independent of new registration code.

## 6. File-wise implementation plan (proposed, not changed)
| Change | File | Work |
|---|---|---|
| Extend | Server/CodeGeneration/Metadata/GenerationMetadata.cs, GenerationMetadataBuilder.cs | Add normalized registration fields only where already saved and approved; stable module identity, page title/label key, menu policy and central grid key; reuse single committed snapshot |
| Retain | GenerationMetadataReader.cs, DesignerReadRepository.cs, Designer persistence | No new DB queries or physical catalog lookup |
| New | Server/CodeGeneration/Output/SharedRegistrationComposer.cs (proposed name) | Compose read-only shared candidates from rendered artifacts and workspace sources; adapt old patch rules, not old registry; typed per-path result/dependencies |
| New or small internal helper | Server/CodeGeneration/Output/SharedRegistrationPatch.cs (only if necessary) | Unique anchor/region, semantic idempotence, collision + ancestor checks; avoid parallel general merge engine |
| Extend | Server/CodeGeneration/Engine/ModuleCodeGenerator.cs | Expose render + normalized snapshot result to selected-workspace orchestrator; stage one combined candidate set; retain standalone metadata-only render for fixtures |
| Extend | Server/CodeGeneration/Output/StagingFileWriter.cs | Include registration candidates/status, host hashes, metadata revision, blocked diagnostics in manifest; read-only no writes to target |
| Extend | Server/Controllers/FreshModelPreviewController.cs; Server/CodeGeneration/Output/WorkspaceModelPreview.cs | Capture selected target once, compose, compare, revalidate active revision and host hashes, return conflict/blocked diagnostics; never Apply |
| Review/update as necessary | Server/Templates/StandardCrud/React/Module.sbn, ListPage.sbn, Queries.sbn; ReactTokenBuilder.cs | Central GridId constant references with correct relative imports; route, lazy load, tags consistency |
| Review only | Ids.sbn, Route.sbn, Api.sbn, DetailPage.sbn, DetailHook.sbn, Controller.sbn, B04/B06/B03/B08/B09 | Ensure identities, endpoint and DI compatibility; don't rewrite if aligned |
| Extend UI if needed | src/components/generation/FreshModelPreviewDialog.tsx; related types, API, CSS and tree files listed in inventory | Group shared files in same physical tree, display blocked/reused/conflict diagnostics and prerequisites, keep apply disabled |
| Reuse | WorkspaceSourceReader.cs, WorkspacePathValidator.cs, ArtifactRegistry.cs | Existing path safety and encoding, collision checks; use stable semantic identities |
| Later | WorkspacePreviewService.cs, WorkspaceChangeApplyService.cs, WorkspaceManifestStore.cs, WorkspaceBackupService.cs, WorkspaceTransactionJournal.cs, WorkspaceRollbackService.cs | Phase06 integration, no second merge/apply stack |
| New tests | tests/CodeGenerator.Rebuild.Phase01 (extend native runner); scripts/test-fresh-model-preview.cjs (extend); new focused registration fixture | Actual composer and integration tests, not just regex; temporary targets only |
| Retain | legacy StandardModuleWorkspaceIntegration.cs, registration templates, legacy audit helpers, Base packs | Keep for reference until Phase07 cleanup; no legacy production calls from fresh |

## 7. Sequential execution gates
| Step | Work | Acceptance gate |
|---|---|---|
| 05A-0 | Verify baseline and boundaries | Hash checkpoint; confirm 21 catalog items; B05/B07 absent; match target profile; isolate disposable copy. |
| 05A-1 | Audit-to-contract reconciliation | Map each S01–S38; resolve metadata menu label/order/icon and grid key without guessing; record blocked decisions. |
| 05A-2 | Identity validation | Parent/list/detail IDs, route/context/component/API keys, GridId pair, endpoint names; detect conflicts with actual target declarations. |
| 05A-3 | Render once | Existing App-only reader and fresh catalog; use one normalized metadata model; no target source to derive metadata. |
| 05A-4 | Patch primitives | Safe bounded reads, unique structural anchors, managed regions, newline/BOM preservation, stable semantic IDs; equal authored registration reuse; malformed or changed region conflict. |
| 05A-5 | Sidebar composition | Import and item candidates only; preserve existing Department, unrelated entries, order; no framework registry change. |
| 05A-6 | Grid pair | Validate existing key/value and duplicates in both files; additive paired candidates; align R02/R06/R12 imports; test tag invalidation. |
| 05A-7 | Translation and audits | Only approved keys actually used; inspect existing en/hi and fixed inventory tests; preserve audit assertions; do not touch authored mismatches. |
| 05A-8 | DI readiness gate | Evaluate Controller/B04/B06 and target concrete classes; no new active DI while held; report existing registration and pending dependency. No controller discovery patch. |
| 05A-9 | Other surfaces | Record Grid Export and OpenAPI review, optional popup/context/SQL separate; no security changes. |
| 05A-10 | Integrate preview | Compose before staging; selected workspace actual diff, blocked/shared statuses, dependencies and host hashes; no target modification. |
| 05A-11 | Regression | Execute offline and native where possible; both existing Department and fresh synthetic Grade/Designation; repeat run and cross-template impacts. |
| 05A-12 | Evidence and checkpoint | Update tracker, manifest, audit and per-test results; no Apply before native gate and Phase06; package only when asked. |

## 8. Regression scenarios (planned, not executed)
- REG-T01: Existing Department menu import/item already matches; no extra entries
- REG-T02: Existing Department GridId 1011 paired catalog reuse
- REG-T03: Existing Department scoped DI unchanged; review B03/B08/B09 compatibility
- REG-T04: Unowned existing directory preview allowed, no ownership adoption
- REG-T05: New synthetic module produces one import/item candidate with distinct IDs
- REG-T06: Second synthetic module does not erase first (simulate approved prior ownership in disposable fixture)
- REG-T07: Repeated identical preview deterministic bytes/status
- REG-T08: Layout-only R05 geometry change leaves shared registrations unchanged
- REG-T09: Control move R05/R09 consistency and shared unchanged
- REG-T10: Page title change only approved menu/label impacts
- REG-T11: Menu visibility does not uninstall module/routes
- REG-T12: Menu sort preserves existing ordering; no forced prepend
- REG-T13: Missing menu file yields blocked diagnostic
- REG-T14: Duplicate/missing anchor blocks patch
- REG-T15: Malformed/duplicate region markers block
- REG-T16: Edited owned region blocks, unrelated edits preserved
- REG-T17: Authored same semantic registration no-op
- REG-T18: Authored conflicting key/import/ID blocks
- REG-T19: Duplicate parent/list/detail IDs and 100-ID block check
- REG-T20: Route/context/component/endpoint/API identity collisions
- REG-T21: Duplicate GridId or grid key blocks
- REG-T22: Runtime/type grid pair mismatch blocks
- REG-T23: Grid pair both proposed and dependencies coupled
- REG-T24: R02/R06/R12 grid constant and cache invalidation alignment
- REG-T25: Lazy List/Detail and deep link via appRouteRegistry
- REG-T26: AppApi injected endpoints, no extra store setup
- REG-T27: DI held for missing B05/B07; no active new registrations
- REG-T28: Existing Program.cs auth/fallback unchanged
- REG-T29: Existing en/hi keys preserved, unknown translation diagnostic
- REG-T30: Malformed JSON / duplicate keys block
- REG-T31: Module audit retains 15 reference identities and additive checks
- REG-T32: Repository smoke retains reference identities; held gate
- REG-T33: Existing popup lookup/manage registrations untouched
- REG-T34: Grid Export capability not auto-granted
- REG-T35: OpenAPI unsupported mapping flagged
- REG-T36: SQL files unchanged / no execution
- REG-T37: Path traversal/symlink/duplicate paths rejected
- REG-T38: Changed target after read invalidates preview
- REG-T39: Workspace or metadata revision drift rejected
- REG-T40: No target bytes changed after preview
- REG-T41: No remove on partial generation
- REG-T42: Existing 21-file tree and R05/R09/B08/B09 regression
- REG-T43: Native .NET/Scriban composer execution
- REG-T44: Real React build/router tests and .NET DI startup (after holds)
- REG-T45: Live DB CRUD and Phase06 atomic apply/rollback (later)

## 9. Evidence actually obtained in this audit
- `node scripts/test-fresh-model-preview.cjs`: PASS compiled TypeScript tree/diff, endpoint source wiring and 21-file catalog paths against AC01; not actual generated C# content.
- `node Server/Templates/SmartOffice/Skeleton/HRMS-AC01/files/scripts/check-module-structure.mjs`: PASS 15 primary modules, 2 embedded modules, 110 TSX files inspected. This tests existing AC01, not proposed composer.
- `python3 scripts/test-hrms-workspace-source.py`: first two hash/manifest checks PASS (1,707 copied files); FAIL at line 44 exact expected path policy exceptions assertion. Script and ArtifactFilePolicy.cs verified byte-identical to original uploaded archive. No fix or bypass; root cause not established, record independently as a pre-existing source-guard failure.
- StandardModuleWorkspaceIntegration.cs and ModuleArtifactService.cs also byte-identical to original archive. Native GmgPhaseThreeWorkspaceChecks.cs contains region/anchor, collision, occupied path, exact patch, audit and lifecycle tests. They were inspected, not run. `dotnet` not installed; no actual C# registration, browser, live SQL, target build or proposed patch execution performed. Two earlier historical test failures remain open from preceding checkpoints.
- All planned changes above require implementation and focused acceptance. No source files modified during this audit; only this documentation added.

## 10. Exact source inventory and SHA-256 at audit checkpoint
Paths are relative to cumulative root. Hashes refer to inspected source files, not all project files. The old generic skeleton is separately listed to avoid mistaking its companion mechanism for AC01. Missing files, if any, are marked not found.

| File | SHA-256 | Original upload byte match |
|---|---|---|
| `Server/Generation/Services/StandardModuleWorkspaceIntegration.cs` | `2d2117ddc147ab5dba3bef0334120e2c94897a99b11ad7f92c6695347eae58ba` | Yes |
| `Server/Generation/Services/SimpleModuleProjectRegistration.cs` | `8c948d5b4eb0c4d0ab3f1f5afe2c42e13a6dc9e5c5d17a274af48a360a659431` | Yes |
| `Server/Generation/Services/Dec01StandardModuleRegistration.cs` | `51fa6149fd3a17efe48f8435c1411d8ff5409d5564e0c3d72ba4cdc795ce38c7` | Yes |
| `Server/Generation/Services/Dec01DepartmentIntegrationReview.cs` | `effd24e250a1d1bbd04aecdba5e9e233c33e30cc69aea68f48881c7ecc2267da` | Yes |
| `Server/Generation/Services/ModuleArtifactService.cs` | `f81e9393da72f99f85e30fb871fbe74e7012387ce835cfde44716e61a15f8e9e` | Yes |
| `Server/Generation/Services/WorkspaceGenerationSource.cs` | `a9f1506235c1be0126f9c8506f32acd5fe480851927a90ca3238d6e2971bfed8` | Yes |
| `Server/Generation/Services/GeneratedOperationMessages.cs` | `832f5965521b9469a2b1c6175b9323118c9d11ec52bca68a956dce05e7ca3b56` | Yes |
| `Server/Generation/Services/GeneratedModuleAudit.cs` | `5d8d022cf99a1171fc1bf45a5ac4563f5327fa28e8450a7be812ebac5eb934c0` | Yes |
| `Server/Generation/Services/GeneratedRepositoryAudit.cs` | `5e1d03ba61b5f07cbdc859d4a74ebe4b5d6233b5e9b685ba61ea815172728aab` | Yes |
| `Server/Generation/Services/GeneratedArtifactRetirement.cs` | `7eef154019de76ede6d9f308a5ea98da4d5cdf097e5d186fb01123c1b596826e` | Yes |
| `Server/Generation/Services/SqlProjectIntegration.cs` | `cf91b1c200ed873286c67a52c3b69cc95519c18a116b709245fa0334650414d7` | Yes |
| `Server/Generation/Services/WorkspacePreviewService.cs` | `76dd8e2518d31eb7863c0b04eeb19a5f59aa5f504641eea7e8fcffb4ec5be244` | Yes |
| `Server/Generation/Models/RegistrationTemplateModel.cs` | `1d30443426305961e3f33645a5a0340ca8b5b47754947e36ab2433f0a4cbca4c` | Yes |
| `Server/Generation/Registry/ArtifactRegistry.cs` | `b9e1847af726e408565c979965a3bfab411a26788d80dbda652fd7276cee60ec` | Yes |
| `Server/Generation/Registry/SymbolRegistry.cs` | `4ac1690cd4ab42d1d69ed0d1e17cd1418eb8043370cc7806531aa8a9426fc618` | Yes |
| `Server/Generation/Registry/ArtifactFilePolicy.cs` | `f1c60f4c8da62a47b7daf159640cc0962d66ecf5c96f08cc02e8c919da96a4c9` | Yes |
| `Server/Templates/SmartOffice/React/Registration/generated-modules.ts.sbn` | `10aea4a0c17b42e677121795b200e98b934c2bd8eea5f4d231f899bec6657a77` | Yes |
| `Server/Templates/SmartOffice/CSharp/Registration/generated-modules.cs.sbn` | `d39a96f3cc6d79377574be52e16fb2276acec364dbbfe16808bb4b62f13108ad` | Yes |
| `Server/CodeGeneration/Engine/ModuleCodeGenerator.cs` | `8fb6f8f9d5aa7c9f214b2d99d509c483f4789a24f6b3e49582531a13bdecd470` | Not in original |
| `Server/CodeGeneration/Engine/TemplateCatalog.cs` | `cde432d5a0311f31c57188f9d73c02ef7882b4d82a6f726dad184f83c66be510` | Not in original |
| `Server/CodeGeneration/Metadata/GenerationMetadata.cs` | `5fc55639ec1785ba857211664ea4aebe673ac2c1ca42c5f74674bda4c03ae2d1` | Not in original |
| `Server/CodeGeneration/Metadata/GenerationMetadataBuilder.cs` | `1125734221790b0b20256eb0eb7775b2c59e44927c8fc2bb6f7b01ab49ee4afa` | Not in original |
| `Server/CodeGeneration/Output/StagingFileWriter.cs` | `b6cf7151aadc8f107f18fc7b9d0ee53eb98feee30111aa52dc0baeb92ffa6040` | Not in original |
| `Server/CodeGeneration/Output/WorkspaceModelPreview.cs` | `1c0d33ede7e2268cd0f137663d3b3a1887d7a8753620c249032dab5bd871fe89` | Not in original |
| `Server/Controllers/FreshModelPreviewController.cs` | `58a2a8fcaf1994deffbf2b8de83eb05449368b89849dac807fc5f01d357736cb` | Not in original |
| `Server/Projects/WorkspacePathValidator.cs` | `ca6fbb1ac56ca053a72abb9bdd8fa579dbddc32c06408c0f962c4dd6f91963d7` | Yes |
| `Server/Projects/WorkspaceManifestStore.cs` | `6e7feb226d691d7b589602d0f3e713b9e1d08d400f29595b0905b5cbfef2c2a7` | Yes |
| `Server/Output/Diff/WorkspaceSourceReader.cs` | `35c27b90fd564d1ada30dbc01cc1e08f401091a59a8972f953bcd47b01cb58fd` | Yes |
| `Server/Output/Diff/ThreeWayComparisonService.cs` | `7ac70b7cab915e14946b17a71d9fe70a3a2d79ff3a2d8b26251c339bb918796f` | Yes |
| `Server/Output/Writers/WorkspaceChangeApplyService.cs` | `da7fb1059d855368b58c112e958d66c42398f5650b4977112129405c756596f5` | Yes |
| `Server/Output/Writers/WorkspaceBackupService.cs` | `275c6e7d718c8525bcff63950f4997b4f4c03cf4c072f8cddf3772b7c69f7936` | Yes |
| `Server/Output/Writers/WorkspaceTransactionJournal.cs` | `de57a3f913956fb811897d05d54234115ea468f4b7e74ad3032afe9670edbd8c` | Yes |
| `Server/Output/Writers/WorkspaceRollbackService.cs` | `e1a644b28b290d330f04f9be8fda374682890dae61920862b784d666dd71b22f` | Yes |
| `Server/Models/Designer/DesignerDocument.cs` | `273275a7fe08a4fbd6fb36413fd6dff954501d596c1b54d34db0ed4fd3573c88` | Yes |
| `src/model/designerLayoutSerializer.ts` | `15874d9a2a5bc3db8993d44372c88fbc5082d3544e98541a56494bd7b4e6a1c9` | Yes |
| `tests/CodeGenerator.Generation.Tests/GmgPhaseThreeWorkspaceChecks.cs` | `a3554d32a0a17065c89290951cecc3da14fe61f0fd383c745d0786a500c7c19f` | Yes |
| `scripts/test-fresh-model-preview.cjs` | `d0801c6d7765df3e30161d00e834f239754a45c18f7a562fb79abb1a81dc3ede` | Not in original |
| `scripts/test-hrms-workspace-source.py` | `04384e910c834c2c573e4a6cea8b2bbfee7c52b023e0dcfdcc61705205c26572` | Yes |
| `Server/Templates/StandardCrud/React/Module.sbn` | `2a488bebabf8ae2ace87e92f67cca69f5cb7868169740e1ecd8b43d868f0d260` | Not in original |
| `Server/Templates/StandardCrud/React/Ids.sbn` | `e98c12eb1388ef834faf3cf119454716cbbb67b0bf2670673f53cb946c062899` | Not in original |
| `Server/Templates/StandardCrud/React/Route.sbn` | `e5e3055ec0121887c51dbbd9cfa4803dd59d064a5dbf0c45b5bdd59f3a5f5d96` | Not in original |
| `Server/Templates/StandardCrud/React/Queries.sbn` | `9011863ee6b3f88b90f5c40a648d372cd540362828c9d31386a7799ef6b24620` | Not in original |
| `Server/Templates/StandardCrud/React/ListPage.sbn` | `b3bd180323669d90371af2b0cb704a385b47d90f13b10f2fbf378ffd6adb9662` | Not in original |
| `Server/Templates/StandardCrud/React/Api.sbn` | `048f1e3e5ab8b95713c02262942c0a87e336eded44a290c0017175e6196a59e3` | Not in original |
| `Server/Templates/StandardCrud/React/DetailPage.sbn` | `15bd55a43df8664db264119cc5cc75dd5c007f2b2ab3f73a083de86fcbbc1a54` | Not in original |
| `Server/Templates/StandardCrud/React/DetailHook.sbn` | `3bd27a76dfa48ec636e5f78dc0bdf4e4d66d749b5ab7e303d7c61e75959bfa12` | Not in original |
| `Server/Templates/StandardCrud/Backend/Controller.sbn` | `c2a957db8d7d9ad14720d1bd90bb67c6a145b5db00e94ed1f0347f52db02d64c` | Not in original |
| `Server/Templates/StandardCrud/Backend/RepositoryInterface.sbn` | `e69a9ee340d1b1649b2ef4d0c8efbfac2ecf139d8d623ea93ddaeeb50a9e8156` | Not in original |
| `Server/Templates/StandardCrud/Backend/ServiceInterface.sbn` | `0a7a32599b12594ada1041aaeafc30a10e779232c87788b01a16b77afab772b7` | Not in original |
| `Server/Templates/SmartOffice/Skeleton/HRMS-AC01/files/client/src/app/config/sidebarMenu.ts` | `04abc457a363b4b100e29cd4a533213bd318a747318326a97e8e61fc6b808194` | Yes |
| `Server/Templates/SmartOffice/Skeleton/HRMS-AC01/files/client/src/app/config/initializeFramework.ts` | `38ac29bc84f098c5cc1acbf09c3ddd8a6fadf45b57b1c0fac89cf7d9134a726e` | Yes |
| `Server/Templates/SmartOffice/Skeleton/HRMS-AC01/files/client/src/app/config/composeSidebarMenu.ts` | `64e5aa903ff450be2b68a8d09c5245e285a5256abb1e5b8468c8de4fabca77c1` | Yes |
| `Server/Templates/SmartOffice/Skeleton/HRMS-AC01/files/client/src/app/config/modules.ts` | `6d4554f250acc8c43dfa8590a25980ea729d61dcf955b85ba73d76685a5388c4` | Yes |
| `Server/Templates/SmartOffice/Skeleton/HRMS-AC01/files/client/src/app/config/workspaces.ts` | `ce6b91fe51bdc62f774d6ef14063f3e9190345e79e8ce13cd5433f8a11158a67` | Yes |
| `Server/Templates/SmartOffice/Skeleton/HRMS-AC01/files/client/src/framework/registry/moduleRegistry.ts` | `20ac107a845a54409b1194d4024ea2297f0558e0893da53be81805259f3dfb18` | Yes |
| `Server/Templates/SmartOffice/Skeleton/HRMS-AC01/files/client/src/framework/registry/workspaceRegistry.ts` | `66f5fcc64d7a1bd407ec712abfa1369368b3a2bf366e39db890893f39e8f26f5` | Yes |
| `Server/Templates/SmartOffice/Skeleton/HRMS-AC01/files/client/src/framework/navigation/router/appRouteRegistry.ts` | `3b45ca757611c12322dec7b8d54f85b917101ffeb5baa25ade4a0a32c0e9d9cc` | Yes |
| `Server/Templates/SmartOffice/Skeleton/HRMS-AC01/files/client/src/framework/navigation/router/resolveAppRoute.ts` | `0645c263623c9441bab4484c64e0398897cadca35daa7cedeec0d51c3925d1f5` | Yes |
| `Server/Templates/SmartOffice/Skeleton/HRMS-AC01/files/client/src/framework/state/store.ts` | `60a6ca2ffed4e11b78ebd2d7da78384fe3e2cd6f966729b590274e35d98d2ffb` | Yes |
| `Server/Templates/SmartOffice/Skeleton/HRMS-AC01/files/client/src/modules/departments/module.ts` | `2ea66ce1970a51b739cc29e2351973f29ee8a30be31631ba4d62ad872dc13356` | Yes |
| `Server/Templates/SmartOffice/Skeleton/HRMS-AC01/files/client/src/modules/departments/ids.ts` | `91881f38667b8ea588a29802dd9ffdb872cc736abb7d6b78feaab2efa5cd162b` | Yes |
| `Server/Templates/SmartOffice/Skeleton/HRMS-AC01/files/client/src/modules/departments/data/department.route.ts` | `24dfe818aa0b96bf7901aa8da531d7dd0c389e028dab730bf19d3ca4c735de9d` | Yes |
| `Server/Templates/SmartOffice/Skeleton/HRMS-AC01/files/client/src/modules/departments/data/department.queries.ts` | `bef0576e866432bee66c9b202a94bdbf02fc904ebe65eeb733c4bbfe59f76201` | Yes |
| `Server/Templates/SmartOffice/Skeleton/HRMS-AC01/files/client/packages/grid-query-core/src/application-grid-ids.mjs` | `959a1195cccd05c32c48a3a67ff2fa08d6eb2c9296a679ad5e12d598ee87ab2b` | Yes |
| `Server/Templates/SmartOffice/Skeleton/HRMS-AC01/files/client/packages/grid-query-core/src/application-grid-ids.d.mts` | `0bdede95cafa4227e124084fa743855e7fb1316b81cc33d4f358c1adfb70faff` | Yes |
| `Server/Templates/SmartOffice/Skeleton/HRMS-AC01/files/client/src/app/providers/AppOptionActions.tsx` | `36a3db86dc2e1be8ffd62e504b853a45e976cfca3e5d9a4d0e98bcfb78761dfd` | Yes |
| `Server/Templates/SmartOffice/Skeleton/HRMS-AC01/files/client/src/app/i18n/locales/en/common.json` | `fe50b3f7df618ba2251940cbc70872f4332676811c35ed88d284047855ea4145` | Yes |
| `Server/Templates/SmartOffice/Skeleton/HRMS-AC01/files/client/src/app/i18n/locales/hi/common.json` | `5ed2ec8164b0835a3f3dd1c79dc58db517208a3f41b8ea87d5d2d8fee9f54e6a` | Yes |
| `Server/Templates/SmartOffice/Skeleton/HRMS-AC01/files/server/ptsOffice.Api/Program.cs` | `3d094a181cbc6a7cec2f14706718b1b73a7c34d62e6efec60124aa2ef3212dbf` | Yes |
| `Server/Templates/SmartOffice/Skeleton/HRMS-AC01/files/server/ptsOffice.Api/Modules/Departments/Data/DepartmentRepository.cs` | `113471e42855b71eb469db2450f005ab5da8d6024e97f5edce2e4c09968a4131` | Yes |
| `Server/Templates/SmartOffice/Skeleton/HRMS-AC01/files/server/ptsOffice.Api/Modules/Departments/Services/DepartmentService.cs` | `6e46952442397ccae99ae7df37b687c3923795f443dcc6bafe847939dbf07623` | Yes |
| `Server/Templates/SmartOffice/Skeleton/HRMS-AC01/files/server/ptsOffice.Api/Modules/Departments/Controllers/DepartmentsController.cs` | `795f802e683611e1f7569878845d41ccf3f3cc3d316ebd18dc7448bbc7407979` | Yes |
| `Server/Templates/SmartOffice/Skeleton/HRMS-AC01/files/server/ptsOffice.Api/Modules/Grids/Services/GridExportCatalog.cs` | `caed315a6bacf696f81ec3ba8090f3f2914e715b0d29546a44200a77df50a21c` | Yes |
| `Server/Templates/SmartOffice/Skeleton/HRMS-AC01/files/server/ptsOffice.Api/Modules/Grids/Services/GridQueryService.cs` | `585b024dbc61606cefcc725136256892681f60003d2d0f13c7a17e68c735fd78` | Yes |
| `Server/Templates/SmartOffice/Skeleton/HRMS-AC01/files/server/ptsOffice.Api/Infrastructure/OpenApi/ApiContractOperationFilter.cs` | `089a36d36f939fee3ec029466ffbc7418aa587ab18a846ab7335ae91ac634145` | Yes |
| `Server/Templates/SmartOffice/Skeleton/HRMS-AC01/files/scripts/check-module-structure.mjs` | `b06a66463f4c6dd3265e8b4292668b793d4164f987b813befba3e7e6ac49a43e` | Yes |
| `Server/Templates/SmartOffice/Skeleton/HRMS-AC01/files/server/tests/Architecture.RepositoryContracts.Smoke/Program.cs` | `2af5346b8262c28981dbdccf8e9a1a9487df5f6bad193c7a93323878b3b42061` | Yes |
| `Server/Templates/SmartOffice/Skeleton/files/client/src/app/config/sidebarMenu.ts` | `8d085856f7d28985fa9abb5276717aa73a057c5660a62278196984247bd676c0` | Yes |
| `Server/Templates/SmartOffice/Skeleton/files/client/src/app/providers/AppOptionActions.tsx` | `fe0568e634f2cbca144852cbdea3f9f683ec2342569bd09d33876663b791f943` | Yes |
| `Server/Templates/SmartOffice/Skeleton/files/server/ptsOffice.Api/Program.cs` | `b1ea81b15d5d82b12a017ffd2c4b5bd82d39760b29698b769cd2486204de8189` | Yes |
| `src/components/generation/FreshModelPreviewDialog.tsx` | `5d6082e617de56f35148d446339d9f4dd025614772fdb09124b3e3e442a56292` | Not in original |
| `src/models/generation/FreshModelPreview.ts` | `77ac40c4f07061f08b2d7220dda2a78d0e6a5505c0b87a61497803a67139d37f` | Not in original |
| `src/model/freshModelPreview.ts` | `d36a1f1046d8fc58da2fc8e9d24b5fd36b3defb78d690210b9b4860d261d30f5` | Not in original |
| `src/api/freshModelPreviewApi.ts` | `766177c91b43c3abf784bdf0949d5a58e0cb828b1abef069a46abea59e289e85` | Not in original |
| `src/components/generation/freshModelPreview.css` | `772e30c2b086fdeea443bdb130be70ae568d3fa05248ce66edc5b9f5d0a71df4` | Not in original |
