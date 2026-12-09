# AR02 reference intake and Phase 01–05A compatibility audit

## Status and source provenance
AR02 is the authoritative **reference for the next development batch**, not yet an activated source-copy/bootstrap contract. Original AC01 pack and its hash-pinned consumers stay intact for rollback and historical tests. The clean AR02 input is copied without alteration into `Server/Templates/SmartOffice/Reference/HRMS-AR02/files`; its separate reference-manifest records each hash. No generator source, business SQL or actual repository has been modified. No ZIP created. B05/B07 remain held until compatibility review and implementation authorization. No target Apply.

- Input: `SmartOffice_AR02_20261202_RuntimeChecked_OpenBrowserGates_CleanSource.zip`
- ZIP SHA-256: `27f529ed4bf618aa035ea842b57eac7e5099ac0852a62634d4495f24f7fab1e5`
- Reference manifest SHA-256: `33f4b6045c744038ad95d4c7b0f4b1928d5fc0ed2bff27fefefebbd077009d73`
- ZIP CRC passed, extracted 1,771 files, verified exact copy for all. AC01 1,786; shared identical 1,589; modified 157; new 25; absent from clean archive 40. Full 1,811-row union is in `AR02_AC01_FILE_COMPARISON.csv`.
- README latest section reports executed native build/DI, targeted SQL and representative authenticated API checks, browser acceptance open; referenced cumulative runtime reports and workbook are not in this clean ZIP. No independent native or browser acceptance here.
- Clean package omits root `scripts/`, AGENTS, five application rules documents, historical docs/handoff and old SqlWriteExecutor.cs. Do not interpret all absent files as removals; SqlWriteExecutor retirement is explicitly supported by source/test. Package.json still references root scripts. Do not copy outdated rules or reconstruct missing scripts as if owner-supplied.

## 21-template path and reference comparison
Reference equality is not generated-source correctness. Actual native rendering and semantic compilation remain mandatory. All target paths exist.

| ID | Template | AR02 Department path | Reference status vs AC01 | Next action |
|---|---|---|---|---|
| B01 | Backend/Controller.sbn | `server/ptsOffice.Api/Modules/Departments/Controllers/DepartmentsController.cs` | Modified | Adapt: service-only GET and writes |
| B02 | Backend/Models.sbn | `server/ptsOffice.Api/Modules/Departments/Models/DepartmentModels.cs` | Unchanged | Retain pattern; re-test native contracts |
| B03 | Backend/Requests.sbn | `server/ptsOffice.Api/Modules/Departments/Models/Requests/DepartmentRequests.cs` | Unchanged | Retain pattern; re-test native contracts |
| B04 | Backend/RepositoryInterface.sbn | `server/ptsOffice.Api/Modules/Departments/Data/IDepartmentRepository.cs` | Modified | Adapt: remove IWriteSession/LockAsync, active DbExecutor transaction contract |
| B06 | Backend/ServiceInterface.sbn | `server/ptsOffice.Api/Modules/Departments/Services/IDepartmentService.cs` | Modified | Adapt: GetAsync plus typed writes |
| B08 | Backend/WriteRules.sbn | `server/ptsOffice.Api/Modules/Departments/Services/DepartmentWriteRules.cs` | Unchanged | Retain pattern; re-test native contracts |
| B09 | Backend/RequestReader.sbn | `server/ptsOffice.Api/Modules/Departments/Infrastructure/DepartmentHttpRequestReader.cs` | Unchanged | Retain pattern; re-test native contracts |
| R01 | React/Ids.sbn | `client/src/modules/departments/ids.ts` | Unchanged | Retain pattern; re-test native contracts |
| R02 | React/Module.sbn | `client/src/modules/departments/module.ts` | Unchanged | Retain pattern; re-test native contracts |
| R03 | React/Model.sbn | `client/src/modules/departments/model/DepartmentModel.ts` | Unchanged | Retain pattern; re-test native contracts |
| R04 | React/FormSchema.sbn | `client/src/modules/departments/config/department.schema.ts` | Unchanged | Retain pattern; re-test native contracts |
| R05 | React/DetailForm.sbn | `client/src/modules/departments/form/DepartmentDetailForm.tsx` | Unchanged | Retain pattern; re-test native contracts |
| R06 | React/ListPage.sbn | `client/src/modules/departments/pages/DepartmentList.tsx` | Unchanged | Retain pattern; re-test native contracts |
| R07 | React/DetailPage.sbn | `client/src/modules/departments/pages/DepartmentDetail.tsx` | Unchanged | Retain pattern; re-test native contracts |
| R08 | React/ListHook.sbn | `client/src/modules/departments/hooks/useDepartmentListPage.ts` | Unchanged | Retain pattern; re-test native contracts |
| R09 | React/DetailHook.sbn | `client/src/modules/departments/hooks/useDepartmentDetailPage.ts` | Unchanged | Retain pattern; re-test native contracts |
| R10 | React/Api.sbn | `client/src/modules/departments/data/department.api.ts` | Unchanged | Retain pattern; re-test native contracts |
| R11 | React/Provider.sbn | `client/src/modules/departments/data/department.provider.ts` | Unchanged | Retain pattern; re-test native contracts |
| R12 | React/Queries.sbn | `client/src/modules/departments/data/department.queries.ts` | Unchanged | Retain pattern; re-test native contracts |
| R13 | React/Route.sbn | `client/src/modules/departments/data/department.route.ts` | Unchanged | Retain pattern; re-test native contracts |
| R14 | React/Service.sbn | `client/src/modules/departments/data/department.service.ts` | Unchanged | Retain pattern; re-test native contracts |

## Backend architecture migration: evidence and file ownership
- `Modules/Departments/Controllers/DepartmentsController.cs`: removed repository constructor injection; GetAsync now service.GetAsync. Existing routes, logging, typed reader and write service calls retained.
- `Data/IDepartmentRepository.cs`: removed IWriteSession from GetForUpdate/Create/Patch; removed LockAsync. The repository implementation now injects DbExecutor, checks EnsureTransaction(masterData: true) for coordinated reads/writes, uses QuerySingleOrDefaultAsync/QuerySingleAsync and ExecuteAsync. UPDLOCK and OUTPUT projection remain; no physical schema discovery in generator.
- `Services/IDepartmentService.cs`: adds GetAsync; preserves typed create/patch/delete. `DepartmentService.cs` injects IWriteExecutor and one IDepartmentRepository; uses ExecuteMasterDataAsync<T>(async token => ...), with locked read before RowVersion check before WriteRules.Patch. Create uses same owning boundary; Delete follows existing single command policy. Do not blindly generalize specialized workflows.
- `Shared/Application/WriteExecution.cs`: public IWriteExecutor uses token-only callbacks; old public IWriteSession/SqlWriteExecutor removed. `Infrastructure/Database/DbExecutor.cs` owns connection, transaction, master-data lock, rollback and lifecycle guards. Existing scoped executor same-instance alias in Program.cs. No regenerate/modify reusable framework.
- Existing pure B02/B03/B08/B09 Department reference files and FieldChange, MasterDataInputs, reader helpers remain available. Current generated inputs differ from baseline and must be checked for error precedence, explicit null, defaults and RowVersion with actual service. Preserve existing B08/B09 constraints until contract review, not assume parity.
- LG01 logging changes (IUtilLog, UtilLog, LogSafety, ApplicationLogWriter etc.) require verification of optional IUtilLog/MethodLogScope pattern and error mapping, not regeneration of logging framework. GT16 grid record links and NT01 notifications preserved as static features; do not generate custom notification/search or related-section features now.

## Phase 05A shared integration audit
| Shared path | Reference status | Required work |
|---|---|---|
| `client/src/app/config/sidebarMenu.ts` | Unchanged | Preserve existing; check composer anchors and actual output |
| `client/packages/grid-query-core/src/application-grid-ids.mjs` | Unchanged | Preserve existing; check composer anchors and actual output |
| `client/packages/grid-query-core/src/application-grid-ids.d.mts` | Unchanged | Preserve existing; check composer anchors and actual output |
| `server/ptsOffice.Api/Program.cs` | Modified | Retain scoped DbExecutor and existing DI; new DI only after complete generated service/repo |
| `client/src/app/i18n/locales/en/common.json` | Modified | Re-audit current host changes; do not overwrite |
| `client/src/app/i18n/locales/hi/common.json` | Modified | Re-audit current host changes; do not overwrite |
| `scripts/check-module-structure.mjs` | Absent from clean AR02 | Missing clean-package script; explicitly block or mark unavailable, obtain owner-approved matching script if required |
| `server/tests/Architecture.RepositoryContracts.Smoke/Program.cs` | Modified | Re-audit current host changes; do not overwrite |
| `server/ptsOffice.Api/Modules/Grids/Services/GridExportCatalog.cs` | Unchanged | Preserve existing; check composer anchors and actual output |
| `server/ptsOffice.Api/Infrastructure/OpenApi/ApiContractOperationFilter.cs` | Unchanged | Preserve existing; check composer anchors and actual output |

## Cutover gaps (do not relabel AC01)
1. `Ac01Baseline.cs` pins AC01 archive/manifest, counts, SQL inventory; its exact copy remains unchanged. `ProjectSkeletonProvider.PlanAc01`, `Ac01DesignerComposition`, `ProjectGenerationService`, `SqlProjectIntegration`, `WorkspaceGenerationSource` and old workspace tests rely on that identity.
2. `WorkspaceContracts.cs`, `WorkspaceService.HasAc01Contract`, `LocalWorkspaceSetupService.ToRegistration`: current recognition requires APPLICATION_APP_CHOICE_RULES.md (absent in clean AR02); AR02 may be misclassified as HRMS-Dec01. Add distinct explicit AR02 contract and strong host recognition, reject mismatched portable project identity, keep existing UI selection behavior. Do not broaden legacy generation gate.
3. `SharedRegistrationComposer.cs` explicitly accepts IsAc01 and uses pinned AC01 module audit. Extend the fresh preview contract for AR02 only after host review; treat missing optional script distinctly and keep no automatic overwrite of developer content. Recheck Program DI same-instance alias, actual controller routing, central GridId pair, i18n and repository architecture smoke.
4. `TemplateCatalog.cs` 21 sources remain intact. Modify `Backend/Controller.sbn`, `Backend/RepositoryInterface.sbn`, `Backend/ServiceInterface.sbn`, associated tokens/tests in next compatibility batch. Review B02/B03/B08/B09; all 14 React reference outputs byte-identical but retest R03/R04/R05/R07/R09 together and central R02/R06/R12 against actual AR02 framework.
5. Keep SQL generation separate. Real app's fresh SQL-only bootstrap policy and changed DatabaseManifest/Combined_Setup/016_ApplicationLogMetadata require re-audit. Generator metadata migration 61 is separate and does not modify the AR02 reference. No automatic SQL execution.
6. Phase 06 apply ownership, conflicts, complete dependency closure, rollback remain gated. Do not add B05/B07 until compatibility plan approved; then use AR02 source patterns only, retain specialized providers/static modules.

## Sequential next work
| Step | Task | Acceptance |
|---|---|---|
| AR01 | Exact reference intake + SHA comparison | Done |
| AR02 | 21 path / shared / backend source impact audit | Done, initial source scope |
| AR03 | Separate AR02 workspace identity and controlled baseline copy initialization | Review clean-source omissions and source-copy ownership; avoid fake AC01 labels |
| AR04 | Align B01/B04/B06 | Service-only controller, new interfaces, source tests |
| AR05 | Re-audit existing B02/B03/B08/B09 and metadata defaults | No SQL inference, actual request/validation compatibility |
| AR06 | Revalidate all 14 React templates and R05/R09 geometry/binding | Native generated React build and control move regression |
| AR07 | Reconcile Phase 05A AR02 composer and host anchors | Existing/no duplicate/new/conflict; missing script handling and no active DI |
| AR08 | Run native fixture against AR02 reference and target | .NET/Scriban / actual generated semantic builds; live isolated DB/browser when available |
| AR09 | Implement B05, B07 against reviewed AR02 contracts | New owning transaction and pure typed write validation; no shared framework rewrite |
| AR10 | DI/architecture acceptance, remaining phases | 23/23 plus applicable registration, SQL, Apply/rollback and end-to-end acceptance |

## Executed verification (this turn)
- AR02 original Node source contract suites: ar02-service-db 12/12; gt16-schema-record-link 4/4; lg01-logging 5/5; notification-nt01 5/5; architecture-react-contracts 14/14. Total 40/40. These are source contract tests, not new generated code or live acceptance.
- Current CG existing AC01-oriented scripts: test-rebuild-phase02.py, test-rebuild-phase03.py, test-rebuild-r05.py, test-rebuild-backend-input.py, test-rebuild-r09.cjs, test-rebuild-shared-registration.cjs, test-fresh-model-preview.cjs all exit 0. Prior mock/syntax/geometry checks only; not AR02 generation compatibility proof.
- No dotnet SDK, live SQL, full browser execution; actual C# compile and integration pending. No changes to source templates or production workspace contract in this intake.
