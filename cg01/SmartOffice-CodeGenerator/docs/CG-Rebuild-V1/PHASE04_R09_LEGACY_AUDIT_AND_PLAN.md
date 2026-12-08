# CG-Rebuild-V1 — R09 Detail Hook: legacy capability audit and implementation plan
Date: 2026-12-02 | Status: analysis only, implementation not started

## 1. Scope and evidence
Current cumulative checkpoint: R05, 18/23 templates. R09 is the only new template in this milestone. B05 Repository and B07 Service remain ON HOLD; B08/B09 are separate later milestones. Existing Designer, App-only metadata reader, SQL persistence, static Base and workspace manager are not to be changed. No ZIP, no target apply, no SQL execution. All proposed changes below are conditional on verified public framework contracts. AC01 is the embedded reference, not independently confirmed as the latest real project.

Source of generation: committed AppTables, AppColumns, applicable App* layout/grid/property records. Never derive metadata from existing TSX or SQL system catalogs. Reference files are used to learn target contracts only. One snapshot, one generation loop, one catalog. Existing target files are read only after generation for comparison.

Audit statuses: ADOPT = usable pattern; ADAPT = pattern needs fresh contracts or safety corrections; PRESERVE = available in old reference/framework, not activated; DEFER = decision or support missing. None means R09 already implemented.

## 2. Capability inventory and reuse decisions
| Audit ID | Source / symbol | Observed capability | Decision and reason | Future retrieval |
|---|---|---|---|---|
| A01 | Shared/DetailHook.sbn | Five exports: binding, detail page query, actions, create, edit | ADAPT to fresh tokens and current imports; no reviewed registry | A01 |
| A02 | ReviewedModuleContext.Values | Section binding via FORM_FIELDS.filter on placed fields | ADAPT to R05 visible sections + supported schema only; stable identity | A02 |
| A03 | ReviewedModuleContext.Values | getRecordId, returned ID, standard non-id key | ADOPT explicit PK; INT only | A03 |
| A04 | ReviewedModuleContext.Values | Header uses searchable text, then first text, then PK | ADAPT only registered suitable field; fallback record identity; no hardcoded name | A04 |
| A05 | DetailHook.sbn | Query skipped for create or invalid positive INT | ADOPT; check blank/invalid record IDs and INT range | A05 |
| A06 | DetailHook.sbn | Save disabled when clean/saving; Back disabled while saving | ADOPT existing navigation IDs and standard actions | A06 |
| A07 | DetailHook.sbn | useBsEntityCreate, session scope, saved ID ref, recordCreated | ADOPT; ensure pending-page save/navigation do not duplicate creation | A07 |
| A08 | DetailHook.sbn + ReviewedModuleContext | Sparse create omits only undefined | ADAPT whitelist supported writable fields; false/zero/null preserved | A08 |
| A09 | ModuleContractResolver.ResolveInitialValue | Literal parser for booleans, text, bounded integers, decimal, float; omit nonliteral SQL defaults | ADAPT to AppColumns.SqlDefaultExpression, SqlScale, Length, Precision; no physical facts or expression execution | A09 |
| A10 | TypeScriptModelResolver | Defaults: empty string, null, bool, zero, exactZero, literal, omit, array | ADAPT scalar subset; do not synthesize server defaults or zero; exact/array deferred | A10 |
| A11 | ReviewedModuleContext | Sparse PATCH compares incoming record and next using Object.is | ADAPT; refetch and post-save stale props must be tested; compare only supported writable values | A11 |
| A12 | ReviewedModuleContext | context.expectedVersion guard, rowVersion suffix, saved revision result | ADAPT to registered RowVersion wire name; reject missing expected token; no latest token fallback | A12 |
| A13 | TemplateContextFactory | Detail source maps rowVersion to framework recordVersion | ADAPT R07 conditionally; verify name collision and post-save refresh | A13 |
| A14 | DetailHook.sbn | useOperationFeedback vs legacy useState messages | ADOPT modern path; PRESERVE legacy fallback reference only | A14 |
| A15 | DetailHook.sbn | failureMessage + getCrudSaveFailure | ADOPT error mapping; preserve field issues and drafts | A15 |
| A16 | FormFieldResolver.AdapterFor | Explicit ValueAdapterKey; derived NullableNumericOption for numeric source / choice id | DEFER unverified adapters; record source/choice semantics and ensure no silent write | A16 |
| A17 | ReviewedModuleContext + TemplateContextFactory | Adapter import and fieldAdapters binding, optional create page adapter prop | PRESERVE; future adapter activation must cover create and edit together | A17 |
| A18 | ModuleContractResolver | Exact number precision envelope, bigint, string[] choice/collection, GUID validation | DEFER; existing fresh generator rejects unsupported wire shapes | A18 |
| A19 | ReviewedModuleContext | Standard/full operation profiles, optional options loader, compact/expanded formatting | PRESERVE old capabilities; no profile registry, options loader or formatting variants in R09 | A19 |
| A20 | BsEntityContracts.ts | supplied and byId sources; repository and return commits; optional adapter | ADOPT supplied/repository only; preserve others for popup/advanced scope | A20 |
| A21 | useBsEntityDetails.ts + BsDetailsModel.ts | Section flattening, optional validators, immutable merge, one persistence boundary, skip unchanged | REUSE framework unchanged; verify guard with refetch and actual write projection | A21 |
| A22 | useBsEntityFormSession.ts | Draft baseline and revision retained across refetch; scope isolation | REUSE; tests with conflicting remote change and multiple records | A22 |
| A23 | useBsEntityFormSession.ts | Revision-only rebase when every projected value is equal | REUSE unchanged; related child save use case deferred, regression test if feasible | A23 |
| A24 | useBsEntityFormSession.ts | Accepted values/revision, external errors, preserve edits made during save | REUSE; test consecutive saves and edits during pending mutation | A24 |
| A25 | BsModuleDetailPage.tsx | Managed edit, pending page, provider adapters, optional managed save | REUSE; keep one save action registration; no duplicate provider | A25 |
| A26 | useBsEntityCreate.ts | Create session uses validation/draft, no invented persisted ID | REUSE; sparse form initial vs create request distinction | A26 |
| A27 | FormSchemaMetadata.cs | Supported scalar options, labels, nullable text, read-only/disabled, advanced diagnostics | ADAPT eligibility and validation; unsupported placeholder not a bindable/writable field | A27 |
| A28 | FormLayoutMetadata.cs + DetailFormTokenBuilder.cs | Saved geometry, section identity, visible sections, placeholder output | REUSE; no second layout resolver | A28 |
| A29 | Legacy reviewed registries / artifact catalog | Historical capability selection and output paths | PRESERVE as reference only; no module-specific registrations or parallel pipeline | A29 |

## 3. Critical gaps / policy gates
- G01: Fresh R03 currently returns an empty CreateRequest from emptyEntity(); establish explicit create-session input type compatible with sparse UI state (e.g. Partial<FormValues> where undefined is supported), not falsely complete FormValues. Keep persisted entity shape independent. Test initial state for text, numeric, boolean, date and read-only fields; never treat UI empty state as required server value automatically.
- G02: GenerationMetadataBuilder computes FormCandidate before FormSchemaMetadata.Build. A visible unsupported field can remain a write candidate. Introduce explicit bindable/supported and writable classifications; align R03, R04, R05, R09 and B02/B03 projections if affected. Placeholder remains visible for review, but no schema binding or payload. Advanced option/adapters with unresolved wire contract block writes, not merely warnings. Review backend contract changes separately; B05/B07 untouched.
- G03: R07 passes raw record, but framework uses recordVersion. Add registered version adapter using actual wire name; protect collision with business field named recordVersion. R09 must require expectedVersion when explicitly versioned and return accepted version. Unknown version registration remains preview diagnostic; do not invent field.
- G04: Legacy sparse PATCH compares against incoming record, whereas framework merges submitted draft into latest record and retains original expectedVersion. For a versioned remote change, the server must reject stale version. For a field already equal to incoming record, framework can skip commit before R09. Post-save stale props can also cause comparison against the wrong accepted state. Test refetch, repeated saves, remote already-equal, draft changes during request, empty PATCH. Do not claim baseline-relative exact patch semantics without proof; if existing framework contract cannot deliver required semantics, record blocker and request separate reviewed framework change (no silent framework edit). Non-versioned records have no optimistic-concurrency guarantee.
- G05: Old default parser depends on physical facts, including uniqueidentifier, decimal precision and exact numeric wire shapes. Port safe literal parsing only against explicit AppColumns facts. Unknown metadata or expression remains omitted/diagnostic; SQL-owned values are not executed or guessed. Distinguish untouched default, explicit null, blank input and omitted value; create validation must not require user to supply server-owned value unless UI policy explicitly requires it.
- G06: Section IDs in fresh R05 are saved SectionName + numeric SectionId/LayoutId. R09 section binding uses exact same SectionName, supported field identities and visibility. Geometry never enters Hook tokens. Canonicalize membership ordering independent of row/col so coordinate-only changes do not churn Hook or Model. R04 ordering may legitimately change. Duplicate section/field IDs rejected.
- G07: R03 model currently divides entity/form based on visibility, and B02/B03 may include form-derived writable fields. Test add/remove/visibility/readonly as actual membership changes; distinguish move from new physical column. Keep table-driven entity properties stable where possible. No metadata migrations in this milestone.
- G08: Old adapter handling is advanced, not fully enabled in fresh R04. Numeric selection, temporal formatting, lookup dependencies, option actions, custom controls, arrays, exact numbers, custom validators and related sections are separate capabilities. Do not silently drop needed adapter while treating field as writable. Preserve detailed audit for later.
- G09: Legacy tests have previously reported conditional-template mock error and ChoiceGroup vs ChoiceGroupId legacy type failure; reproduce and classify independently of R09. Actual Scriban engine test is required to prove render; static token substitutions alone insufficient.

## 4. File-wise sequential implementation (proposed)
| Task | Source to consult | Target change / acceptance | Dependency |
|---|---|---|---|
| H01 | Shared/DetailHook.sbn; AC01 Department/State hooks | Inventory five exports, compare current imports and signatures, choose modern feedback branch | A01,A14 |
| H02 | ReviewedModuleContext.Values | Port section binding algorithm only, not target registration | A02 |
| H03 | ReviewedModuleContext.Values; fresh GenerationMetadataBuilder | Resolve PK by ColumnId and WireName, enforce existing INT gate | A03 |
| H04 | TypeScriptModelResolver.ResolveField pattern | Inventory default kinds and supported scalar initial states | A10 |
| H05 | ModuleContractResolver.ResolveInitialValue | Safe literal parsing against AppColumns only; note unresolved defaults | A09,G05 |
| H06 | TemplateContextFactory; useBsEntityDetails | Confirm recordVersion adapter and expectedVersion signature | A12,A13 |
| H07 | FormLayoutMetadata | Reuse existing snapshot and saved hierarchy; no new reader | A28 |
| H08 | DetailFormTokenBuilder; GenerationField | Resolve visible SectionName, ColumnId and WireName | G06 |
| H09 | ReviewedModuleContext; FORM_FIELDS | Emit deterministic section membership, filter schema entries; reject duplicates | H07-H08 |
| H10 | BsEntityBinding; legacy field_projection | Project bindable values, including supported read-only | G02 |
| H11 | BsDetailsModel; legacy withFields | Immutable merge; do not overwrite non-form fields; preserve entity data | H10 |
| H12 | GenerationMetadataBuilder; FormSchemaMetadata | Separate visible/bindable/writable/technical eligibility; diagnose unsafe adapters | G02,G08 |
| H13 | ReactTokenBuilder; Model.sbn | Define sparse create-session type and initial values; separate request and entity | G01,G05 |
| H14 | ReviewedModuleContext | New DetailHookTokenBuilder.cs using common tokens and safe JSON literals | H07-H13 |
| H15 | legacy hook; Queries.sbn | Record query, create/invalid skip, loading/error/valid result | A05 |
| H16 | legacy header_value; SearchColumnIds | Select registered eligible display field, else key; translated title | A04 |
| H17 | legacy Actions; Ids.sbn | Save/Back; correct parent/list IDs and disable conditions | A06 |
| H18 | useBsEntityCreate; legacy hook | Scoped create session, initial state, schema and feedback | H13 |
| H19 | legacy create_projection | Whitelist supported writable fields; omit undefined only; preserve explicit null/false/zero | H12 |
| H20 | useBsPendingPage; workspace commands | Register dirty/save/discard; test create record transition and double-save | A07 |
| H21 | BsEntityCommit; legacy edit session | Use existing edit framework repository commit, no duplicate lifecycle | A21 |
| H22 | legacy patch_projection; BsDetailsModel | Sparse writable patch; test latest-record vs captured baseline semantics; block unsafe case | G04 |
| H23 | legacy edit_revision_guard | Explicit RowVersion conditional; reject missing captured token | G03 |
| H24 | legacy edit_revision_result; session baseline | Return accepted entity/revision; test two saves without reload | G04 |
| H25 | getCrudSaveFailure; useOperationFeedback | Typed error mapping, validation and retained draft; no duplicate feedback | A15 |
| H26 | legacy Shared/DetailHook.sbn | New StandardCrud/React/DetailHook.sbn; no old template registry | H14-H25 |
| H27 | R03 Model.sbn + ReactTokenBuilder | Update initial/session type, stable entity and request projection | H13 |
| H28 | R04 FormSchema.sbn; FormSchemaMetadata | Ensure supported fields, readonly/disabled validation and schema coverage | H12 |
| H29 | R07 DetailPage.sbn; TemplateContextFactory | Conditional recordVersion mapping; create provider and edit commit typed alignment | H23 |
| H30 | R05 DetailFormTokenBuilder | Verify section identity and supported schema; change only if inconsistency requires | H09,H12 |
| H31 | R10/R11/R12/R13/R14 templates | Verify generated API/provider/query/service/route signatures and returned entity; no unnecessary changes | H18-H24 |
| H32 | ModuleCodeGenerator.RenderAsync | Invoke new token builder once; no second DB read or parallel generation | H26 |
| H33 | TemplateCatalog | Add R09 path client/src/modules/{{ module_key }}/hooks/use{{ entity_name }}DetailPage.ts; 19 entries | H32 |
| H34 | FreshModelPreviewDialog / WorkspaceModelPreview | Existing tree/diff shows 19 files; staging only; no removed files inferred | H33 |
| H35 | docs/CG-Rebuild-V1 | Update tracker, deferred register, manifest, plan and evidence; preserve originals | all |

### Implementation batches and stop gates
- 04E H01–H06: contract adoption; no whole legacy classes copied. Gate: source-level ownership and App-only provenance.
- 04F H07–H13: normalized membership, supported eligibility, defaults and model alignment. Gate: no omitted schema field in payload, exact membership, type-safe initial state.
- 04G H14–H26: one hook token builder and one template. Gate: create/edit/error/concurrency behavior tests. No new framework, registry, physical discovery or specialized module code.
- 04H H27–H35: linked template corrections, catalog, compare and documentation. Gate: all 19 output paths and cross-template tests, staging read-only. If B02/B03 or R01/R02 need changes record why; B05/B07 excluded; B08/B09 not implemented in R09.

## 5. Change-impact regression matrix
Expected behavior is a target acceptance criterion, not a claim current templates already satisfy it. A pure placement operation keeps physical metadata fixed.
| Designer change | R03 Model | R04 Schema | R05 Form | R07 Page | R09 Hook | Other checks |
|---|---|---|---|---|---|---|
| Move control between visible sections | Stable membership, expected unchanged | Order may change | Changed section | Unchanged | Changed section binding | B02/B03 unchanged; IDs/GridId unchanged |
| Move control within same section | Unchanged | Order may change | Changed geometry | Unchanged | Unchanged membership; canonical ordering | Backend unchanged |
| Change section/control RowSpan or ColSpan only | Unchanged | Unchanged unless ordering changes | Changed | Unchanged | Unchanged | 8/12 tracks + section grid |
| Add or remove empty section | Unchanged | Unchanged | Changed | Unchanged | Binding changes only if empty section identity included by policy | No physical changes |
| Rename section identity | Unchanged | Normally unchanged | Changed | Unchanged | Changed id | Title-only edit should not change identity |
| Place an existing unplaced field | Form values/request membership may change; entity still same fields | Add supported schema | Add control | Normally unchanged | Add binding/payload if writable | Backend write contracts may change; no SQL DDL |
| Remove placement | Form membership may change; entity retains column | Remove | Remove | Normally unchanged | Remove binding/payload | No file removal inferred; B02/B03 review |
| Hide control or section | Form membership may change | Remove applicable fields | Hide | Normally unchanged | Remove binding/payload | Entity stays complete |
| Read-only/disabled change | Request eligibility changes, entity remains | Flags/validation change | Props change | Normally unchanged | Write projection changes | B02/B03 applicable write contract review |
| Control type/options/label change | Only if wire/eligibility changes | Changed | Component/label may change | Normally unchanged | Only if binding/adapter/write eligibility changes | Unsupported controls must not enter payload |
| Explicit SQL nullability/default change | Type/initial values may change | Applicable empty value | Normally unchanged | Normally unchanged | Initial or projection changes as needed | B02/B03 type review; no physical SQL execution |
| PK or RowVersion contract change | Entity/request types | If placed | If placed | Conditional adapter/key changes | Identity/concurrency changes | R10-R14, B01-B04/B06 review; unsupported keys deferred |

## 6. Focused test plan — execution layers
Static audit, native generator fixtures, TS typechecking with actual target dependencies, framework session tests, live SQL/browser tests are separate evidence layers. A mocked template shape probe does not prove native Scriban execution. Current environment has no dotnet executable; no new tests run for this analysis. Keep runtime gates pending until actually performed.
| ID | Scenario | Acceptance |
|---|---|---|
| T01 | Department single section | exact section identity + all supported fields |
| T02 | Multiple sections, different internal widths | one binding per visible section, no duplicates |
| T03 | Move existing control across sections | R05/R09 changed; R03/R07/B02 unchanged; R04 ordering reviewed |
| T04 | Non-standard INT PK GradeKey | query, binding, create returned ID, save identity correct |
| T05 | Initial form state | safe literals/undefined, no fabricated default, validation |
| T06 | false | included in sparse create/patch |
| T07 | 0 | included in sparse create/patch |
| T08 | explicit null | included when allowed; undefined omitted |
| T09 | unchanged values | no network mutation or empty patch |
| T10 | read-only/disabled | display but never write |
| T11 | hidden/unsupported | no schema or payload for placeholder; entity retained |
| T12 | RowVersion enabled | captured token, wire name, adapter |
| T13 | non-versioned | no invented concurrency token |
| T14 | missing expectedVersion | no update call |
| T15 | accepted revision | second save uses returned revision; stale incoming props checked |
| T16 | failed save | field issues mapped; draft retained |
| T17 | pending page | dirty/discard/save/navigation; no double create |
| T18 | R03/R04/R05/R07/R09 coherence | typed compile, exact section and field membership |
| T19 | second generic module | no hardcoded names/IDs; output paths |
| T20 | repeat same snapshot | byte-identical generated files |
| T21 | coordinate-only change including 3/8 span | R05 changes; R09 unchanged; no 8-to-12 rounding |
| T22 | same-section reorder | R04 may reorder, R09 membership stable |
| T23 | add/remove placement, hidden section | entity preserved; writes update only applicable fields |
| T24 | rename section/title | identity vs presentation behavior |
| T25 | remote refetch with conflicting data | captured version; conflict returns failure and preserves draft |
| T26 | remote refetch already equals draft | no-op behavior explicitly evaluated; no silent conflict claim |
| T27 | edit while save in flight | later edits retained; next payload correct |
| T28 | revision-only remote refresh | framework allowed rebase when all projected fields equal |
| T29 | two record/page scopes | no draft leakage or wrong save target |
| T30 | malformed/unknown default expressions | never evaluated; omit/diagnose; unsafe literal rejected |
| T31 | numeric choice / unresolved adapter | safe supported conversion or blocked write with review diagnostic |
| T32 | invalid/create record IDs | query skip; INT bounds; no invalid navigation |
| T33 | API integration | R10–R14 contracts, GET/POST/PATCH mocks and returned entity |
| T34 | catalog and comparison | 19 paths, New/Modified/Unchanged, no delete, apply disabled |
| T35 | existing R05 regression | 8/12 grids, independent section widths, spans, overlaps, roundtrip |
| T36 | legacy failure classification | reproduce old test independently; no silent legacy modifications |
| T37 | native App-only source audit | no sys catalog access or old target registry in fresh call graph |
| T38 | actual target build / browser | after dependencies and B05/B07/B08/B09 gates; not complete CRUD yet |

## 7. Evidence files and future capability recovery
Use existing `scripts/test-gmg-phase2-react-source.cjs`, `scripts/test-gmg-phase2-bs-session.cjs`, `tests/CodeGenerator.Generation.Tests/GmgPhaseTwoCoreChecks.cs`, `scripts/test-designer-layout.cjs`, `scripts/test-designer-document.cjs`, `scripts/test-form-tsx.cjs`, `scripts/test-fresh-model-preview.cjs`, and current R05 verification documents as references. Add R09-specific tests rather than alter legacy tests to force a pass. Record exact command, input fixture, exit code and limitations. The legacy regex-based mock does not render Scriban conditionals; native engine verification remains required.

Deferred capability ledger: preserve A16–A19 (adapter, exact numeric, collection, option loader, profile variants), A20 return/byId, A23 related-child revisions, advanced validations/options and custom controls. Record exact capability ID, source path/symbol, dependencies, reason not enabled, future gate. No new relationship UI, related section generation, custom search or notification generation. Existing framework features stay as source, not newly generated files. B05/B07 hold until user provides updated real project. B08/B09 later.

## 8. Completion definition
- R09 candidate source implemented + 19/23 catalog, R03/R04/R05/R07/R12 consistency; all applicable cross-template tests executed or clearly pending with blocker.
- Source implementation status separate from native generation, full target build, live DB and browser acceptance; do not mark full CRUD accepted. Apply disabled and no ZIP until requested.
- Maintain cumulative checkpoint and relative original-file backups. This audit adds documentation only; no generation source edits.

## 9. Exact source index (SHA-256 at audit time)
- `Server/Templates/SmartOffice/React/Modules/Shared/DetailHook.sbn` — `3529522ccc8fcc0559ea6efa7f5f2255ab350bccf11b81bb11f55d358b1ae76a`
- `Server/Templating/ReviewedModuleContext.cs` — `54aabe8c7fdffa609d68edfd319b6f13f4efd861d58685caabb831c7d1e448bf`
- `Server/Templating/TemplateContextFactory.cs` — `6825a0e28dc1c072d611f9dee8004c6edbfa876915bad3de24b0419bd8dc63fe`
- `Server/Generation/Resolvers/TypeScriptModelResolver.cs` — `11bb8e25380d004b4681ca99af85e0cc72b0b5c48a9a1f56552ad7b8542f9d5b`
- `Server/Generation/Resolvers/ModuleContractResolver.cs` — `1dbc99a34fa58c8a61193c3f39b1a33a365850e1a589211f1b03b44eb90bd45b`
- `Server/Generation/Resolvers/FormFieldResolver.cs` — `6c89217a9720de818083538ff467578e1cc935588d4f9fd6c047eb5dd0a59ce4`
- `Server/CodeGeneration/Metadata/GenerationMetadata.cs` — `5fc55639ec1785ba857211664ea4aebe673ac2c1ca42c5f74674bda4c03ae2d1`
- `Server/CodeGeneration/Metadata/GenerationMetadataBuilder.cs` — `ec0b471a2958b7d212ec965246c6f0acfbaa5bbea401da72c494e36327122bb4`
- `Server/CodeGeneration/Metadata/FormLayoutMetadata.cs` — `6031a20302885faf681931444e4d15bc24acaeb1bab73ad302923f1bacbd39e2`
- `Server/CodeGeneration/Metadata/FormSchemaMetadata.cs` — `65f62594014c14ff8a01862d3ed994676f573927dcb19985906cbbde44f622d2`
- `Server/CodeGeneration/TokenBuilders/ReactTokenBuilder.cs` — `99d614fc327b822047c6b6f0dee7e9998f26a61dfa578707352261d43e89f7ae`
- `Server/CodeGeneration/TokenBuilders/DetailFormTokenBuilder.cs` — `675f8e818686ec069dea753d3c458ae263f8c2ce63dbb9574bb23ddd40713eb5`
- `Server/CodeGeneration/Engine/ModuleCodeGenerator.cs` — `e7feb92535dce239c485104b8e52cae1936df5838a28e0baffd1f516bea8a8f3`
- `Server/CodeGeneration/Engine/TemplateCatalog.cs` — `18d96a0a9d5ea6e0dd448fb4b1a181dfbe81d076bbd51f501e1c643302515cae`
- `Server/Templates/StandardCrud/React/Model.sbn` — `d9c433f85b0017a92eed5bde0bc8b340cb917fb790fec8fcc7d93ad4b06f535c`
- `Server/Templates/StandardCrud/React/FormSchema.sbn` — `0d69a2199a053484d68a48b88a5c945ecbf3ec9784decae1186642d61fc6c5d3`
- `Server/Templates/StandardCrud/React/DetailForm.sbn` — `0020cb9cbcc77766ab9e919a6713bc4bc23b8c532697924137da7596131cf696`
- `Server/Templates/StandardCrud/React/DetailPage.sbn` — `d15b1b8036639cefcdd18dddbb49da1fe16b4bf8a0325d5928b7425356113669`
- `Server/Templates/StandardCrud/React/Queries.sbn` — `9011863ee6b3f88b90f5c40a648d372cd540362828c9d31386a7799ef6b24620`
- `Server/Templates/StandardCrud/React/Api.sbn` — `048f1e3e5ab8b95713c02262942c0a87e336eded44a290c0017175e6196a59e3`
- `Server/Templates/StandardCrud/React/Provider.sbn` — `a7e0de6dfe792791172b996b65682378e7b02e64e9e72b0fb82485bb2dfed3fb`
- `Server/Templates/StandardCrud/React/Service.sbn` — `34a17aad37483927b7d42e477e1435c56d2004fb51657db0e178794fc0f191ea`
- `Server/Templates/StandardCrud/React/Route.sbn` — `e5e3055ec0121887c51dbbd9cfa4803dd59d064a5dbf0c45b5bdd59f3a5f5d96`
- `Server/Templates/StandardCrud/React/Ids.sbn` — `e98c12eb1388ef834faf3cf119454716cbbb67b0bf2670673f53cb946c062899`
- `Server/Templates/SmartOffice/Skeleton/HRMS-AC01/files/client/packages/my-bs-controls/src/page-framework/entity/BsEntityContracts.ts` — `5e0b31e304df957c2c46120cf4f25b467f74cb79a0a49baa943ae28ffa767493`
- `Server/Templates/SmartOffice/Skeleton/HRMS-AC01/files/client/packages/my-bs-controls/src/page-framework/entity/useBsEntityDetails.ts` — `dba50c1acb808b9101d6077607831eeb5f2424424b5aca31f41ae2ab0efe30b9`
- `Server/Templates/SmartOffice/Skeleton/HRMS-AC01/files/client/packages/my-bs-controls/src/page-framework/entity/useBsEntityFormSession.ts` — `de1a4e326f3b762798511f4556149a61d46c2ce00999c87a4ec5b4c31bf399f0`
- `Server/Templates/SmartOffice/Skeleton/HRMS-AC01/files/client/packages/my-bs-controls/src/page-framework/entity/useBsEntityCreate.ts` — `bd6b522c4246302d50341f4917518fd4a19f37a292ebbfe9ef14cc3fa056fc4b`
- `Server/Templates/SmartOffice/Skeleton/HRMS-AC01/files/client/packages/my-bs-controls/src/page-framework/entity/BsDetailsModel.ts` — `6819c03b31fd19631a062092be6bd57766491fb0f1644c64d2dac29775154228`
- `Server/Templates/SmartOffice/Skeleton/HRMS-AC01/files/client/packages/my-bs-controls/src/page-framework/entity/BsModuleDetailPage.tsx` — `18dd5b2e48454191e97e6daf2a763775321473816a51b6a49f9421cbd219940d`
- `Server/Templates/SmartOffice/Skeleton/HRMS-AC01/files/client/src/modules/departments/hooks/useDepartmentDetailPage.ts` — `130f44a5231fbd8b9a92995844271f0c646c94b87b2af02243a85158b95921d4`
- `Server/Templates/SmartOffice/Skeleton/HRMS-AC01/files/client/src/modules/departments/pages/DepartmentDetail.tsx` — `13755661eed05721ca3ef6dc203657eeaf90356e131e34d1cddce7d7003bd97e`
- `Server/Templates/SmartOffice/Skeleton/HRMS-AC01/files/client/src/modules/departments/model/DepartmentModel.ts` — `3aa9d20332d70888d7e62a61b11b5d73c7395cd77b57c0cf0bc42b18774a03f1`
- `scripts/test-gmg-phase2-react-source.cjs` — `d582616d5d1273ee782a882465be5cd04e3fa63a46dda64bed5c7b46f87b38a9`
- `scripts/test-gmg-phase2-bs-session.cjs` — `a8ad1b4874533ce422a11aa29f1bd844fe0da5054089b5ff7aeb0b300914bfb3`
- `tests/CodeGenerator.Generation.Tests/GmgPhaseTwoCoreChecks.cs` — `97703fa0e17c417f8520b27e60e1aff145fad2c07f5dee319b9c3e84a5251f5a`
