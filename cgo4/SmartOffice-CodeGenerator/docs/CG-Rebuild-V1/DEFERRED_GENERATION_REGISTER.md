# Deferred register

| ID | Item | Reason / disposition |
|---|---|---|
| D001 | Manage popup generation | Discuss reusable popup metadata later |
| D002 | Custom Search | Outside scope |
| D003 | Phone sections | Preserve Base; no specialized new template |
| D004 | Address sections | Preserve Base; no specialized new template |
| D005 | Relationship Designer | HOLD; no new workflow |
| D006 | Complex SQL definitions and constraints | Require sufficient approved App metadata for deployment SQL; no execution |
| D007 | Notifications | Outside scope |
| D008 | Historical Write Parser | No new template; preserve existing source/tests |
| D009 | Exact-number/bigint, multi-select collections, unsupported logical types, non-INT key contracts | Phase 01 fails closed rather than guessing. Add only after reviewing existing wire/precision and write contracts. |
| D010 | Choice-backed writes | Model fields can render; log review; use application metadata to validate active choice contract before write/CRUD completion. |
| D011 | Required create fields not editable | Log UI-required fields not editable; later define actual supplied value or server default in approved metadata; not a complete module. |
| D012 | SQL defaults and additional technical audit fields | Phase 01 uses no inferred initializers and never evaluates SQL. Later validation/projection and protected-field review required. |
| D013 | Runtime applicationMetadata.json and shared integration | Review actual registration contract and ownership; no automatic merge in preview. |
| D014 | Authoritative Base selection and old-engine cleanup | Current embedded AC01 is reference, not independently confirmed latest real project. Retain all old packs until controlled cutover. |
| D015 | Native execution verification | .NET SDK absent; DNS unavailable for SDK acquisition. Run provided commands on development machine. |

| D016 | Missing physical facts in App metadata | Eight SQL metadata fields implemented in AppColumns + API + editor + model preview; explicit values are consumed. Manual migration and per-column data entry pending. Production SQL/write templates still need review of actual precision/length, identity seed/increment, computed persistence, expression validation and other unsupported DDL contracts. Unknown non-key nullability is conservative; no catalog fallback. |
| D017 | Technical fields and RowVersion | Explicit registered SqlIsRowVersion now maps to C# byte[] / TS base64 string and is excluded from editable writes. No unregistered technical field is invented. Actual concurrency request, repository and service contracts remain pending. |

Phase 01 uses registered columns only and rejects invalid hierarchy, unsupported logical types, and missing mapped/PK columns. Unknown physical facts are review blockers for complete CRUD/SQL, not a reason to halt the model preview. The user-approved AppColumns migration is supplied; it has not been executed.

## Phase 01B additions
- D018: Full target-compatible CRUD model/write and RowVersion contracts remain pending; Apply intentionally disabled.
- D019: Staging retention and production apply/conflict ownership integration deferred; no automatic retirement in partial preview.
- D020: Native .NET, SQL and actual browser verification pending. Existing embedded AC01 Department layout may need explicit Parent Tab in isolated DB.

## Phase 02 additions
- D021: B03/R03 preview create inputs and defaults, temporal types/conversion, complete write eligibility, validation and normalization require B08/B09 and service implementation. UI requiredness does not imply SQL NOT NULL. B02 separates write values from PATCH command. Explicit registered RowVersion flows to PATCH; no unregistered concurrency field.
- D022: R13 Route depends on R12 Queries; R12 is next batch. No test-only stub belongs to target output.
- D023: R04 supports basic compatible controls, explicit source/choice/action keys and validated static options; missing labels or invalid control metadata are omitted from the preview schema with per-field notes. Advanced settings (including validation JSON, option dependencies, option columns, custom formatting, adapters), non-editable placed fields, and actual runtime registrations remain to be reviewed. Model fields are retained. No new metadata schema or specialized code.

## Phase 03 additions
- D022: R12 source now implemented; native verification still pending.
- D024: **B05 Repository and B07 Service ON HOLD by user.** No implementation, catalog entry or generated file until revised real project supplied and reviewed. Preserve existing source and interfaces.
- D025: B01 preview relies on B09 request reader and B05/B07 implementation; R07 relies on R05/R09. GridId and searchable ColumnIds read from committed metadata; shared registrations and label-key compatibility require review. No apply.

## Phase 04 R05 additions
- D023 update: read-only and disabled placed controls now have schema entries and visible preview wrappers; no write candidates. Read-only controls are conservatively disabled in the R05 preview; R09 must bind values and review exact presentation. Advanced settings remain open.
- D026: Missing LayoutUnits or SectionColumns use existing Designer reload fallbacks (8 and outer width respectively) with a review note; explicitly Final Save. Missing/invalid one-based geometry or overlap rejects generation. No forced 8-to-12 conversion.
- D027: Unsupported scalar controls without usable schema get an explicit review placeholder; hidden sections/controls not rendered. Specialized related/custom controls and incompatible wire contracts remain rejected/deferred. Section toolbar and runtime lookup/action bindings require review. AutoHeight uses saved span and intrinsic sizing, not guessed pixel height; actual responsive and fixed-height behavior needs browser acceptance.
- D028: Historical scripts/test-form-schema.cjs fails on ChoiceGroup vs ChoiceGroupId in unchanged tests/legacy-phase08/model/generation/formSchemaFields.ts. Do not fix legacy generator as part of R05.
- D025 update: R05 source now supplied; R09 remains pending.

## Phase 04 R09 additions
- D025 update: R05 and R09 source supplied; controller remains dependent on B09/B05/B07 and production integration.
- D029: Unsupported or unverified adapter/advanced settings are excluded from FormSchema and request projection; R05 shows a review placeholder, entity field retained. Explicit nonnumeric/text source registrations still require target review. Numeric choice adapters, exact numeric, temporal conversion, custom validators, related sections and options loaders remain separately reviewed capabilities (audit A16–A27).
- D030: Sparse initial form state is Partial<FormValues>; only explicit SQL bit, bounded integer and quoted character literals are parsed as safe initial defaults. No arbitrary SQL execution. Unrecognized, server-owned, decimal/float and temporal defaults omitted and diagnosed. UI default/SQL default semantics, create requiredness and empty-value handling require actual framework/server tests.
- D031: Existing public edit callback receives assembled entity and captured expectedVersion, not original dirty patch. R09 compares current supplied record to assembled entity, sends only changed writable fields, and passes captured token. Remote already-equal skip, revision-only rebase, stale props following successful save, concurrent save edits, no-version races and scope isolation require real session acceptance. No framework source changed; no claim of exact captured-baseline sparse patch semantics. Do not enable apply until reviewed.
- D032: Legacy test-gmg-phase2-react-source.cjs fails parsing unprocessed Scriban conditional branches (48 diagnostics). Original source and test preserved. D028 ChoiceGroup/ChoiceGroupId failure reproduced.
- D033: Native fixture, actual target React dependency build, real framework session, live DB/HTTP/browser verification blocked in current environment.

## Phase 04 B08/B09 additions
- D025 update: B09 and B08 source supplied; B01/B02/B03/B04/B06 integration must be reviewed against updated B05/B07 before production.
- D034: Unknown SQL nullability rejects null in preview; nonliteral/phone/rich-text default omission fails with review diagnostic; typed full-write record cannot express server-owned omitted insert values. Non-null temporal writes rejected pending explicit conversion/UTC/storage policy. Safe scalar literal subset reused only on omission. Review final Create/PATCH semantics with service.
- D035: Registered decimal/numeric precision 1–28 and explicit scale checked without rounding. Money, larger/exact decimal, temporal, full physical-storage rules, advanced validators, relationship and dynamic choice membership require reviewed metadata/service policy. Static options only. No sys catalog fallback.
- D036: Generated reader uses existing master-data shape/error helpers; PATCH revision extraction uses registered wire name, deferred to held B07 for missing/stale checks and error precedence. Case/duplicate/unknown handling strict; historical module-specific validation messages/order and no-op policy not assumed identical. Full-write merge validates all candidate values. Verify target DTO, B03, B04/B06, B07 and repository contracts together.
- D037: Native B08/B09 fixture authored with real generated source and unchanged shared code, not executed without SDK. Phone/rich-text, numeric/temporal edge cases and live HTTP/DB behavior require additional native/target tests. Existing D031–D033 remain open. Do not enable Apply.

- D038: Phase05A preview assumes AC01 exact supported anchors and literal identity declarations. Re-audit all registrations, API routes, dynamic/computed identities, protected file ownership and collision coverage on the owner's updated baseline. Native composer/DI/router verification pending; no automatic ownership adoption or Apply.
- D039: New menu entries use the already imported generic Menu icon, saved ShowInMenu and append-only ordering. Existing authored icon, visibility, title and order remain untouched; explicit sort/label/icon changes require approved policy. Managed region differences are conflicts until manifest/ancestor reconciliation (Phase06).
- D040: Locale keys checked, existing content preserved; missing approved labels/translations reported, not fabricated. Explicit Grid Export authorization and OpenAPI mapping deferred for revised real project. Repository smoke and DI activation held with B05/B07.
- D041: Host fingerprint and second committed snapshot read are preview freshness checks, not transaction or apply authorization. Full structural route/symbol checks, target compilation, metadata freshness at Apply and ownership/rollback gate remain outstanding.

## AR02 reference cutover gates
- AR02 target contract identity and clean-source script omissions: active source-copy/bootstrap and shared composer remain AC01 until reviewed.
- B01/B04/B06 compatibility: service-only controller, no IWriteSession, token-only transaction scope.
- B05/B07 implementation and new DI remain held until AR02 contract review.

## AR02 implementation update (supersedes hold statements above)
- D024: B05/B07 source hold released by owner-supplied AR02 and approval. All 23 source templates now registered; no runtime acceptance implied.
- D042: AR02 exact-copy baseline plan uses the owner clean pack. Missing owner root scripts/docs and fresh Designer schema composition require reviewed setup; no obsolete AC01 tooling copied into AR02. Native initialization not executed.
- D043: Standard B05 uses dbo + metadata-registered identifiers, INT identity PK, parameterized values, locked reads, explicit full-write field list and OUTPUT. Unknown storage flags, non-identity keys, soft-delete, required nonwritable fields, temporal writes, incomplete decimal and dynamic option contracts block writes and new DI proposal. Temporal read strings use SQL style 126; exact UTC/DateTimeOffset wire parity must be verified. Specialized reference validation and provider-specific workflows deferred.
- D044: AR02 service preserves reference order (locked read, not found, non-object, captured version, pure rules, persistence); versionless variant omits concurrency check. Actual transactional isolation/rollback, error precedence and delete semantics require live fixtures. B08/B09 server-owned default, exact numeric and other restrictions remain.
- D045: AR02 DI is an additive preview candidate only, guarded by both implementation templates, metadata readiness and same-instance DbExecutor registration. Existing authored registration retained. Actual symbol resolution/semantic build, full structural collisions, locale additions, Grid Export/OpenAPI and architecture-smoke coverage remain acceptance gates.
- D046: SQL generation, ownership/Apply/rollback integration, legacy cleanup and full end-to-end regression remain separate phases. No target repository modified, no SQL executed.

- D047: Phase05B SQL01 source implemented as insert-or-verify review artifact for a separately prepared DB. Existing differing metadata or incomplete grids fail closed; reviewed update/removal migrations (including SchemaVersion bump, ownership, prior snapshot and version conflict policy) remain deferred. No AppTables/AppColumns writes; registered identities and approved extensions prerequisites.
- D048: Canonical setup/manifest composition, database DDL, specialized stored procedure integration, joined/related grid metadata and unknown runtime toolbar behavior deferred. Preserve legacy source references from Phase05B audit.
- D049: Native ScriptDom/render, replay/rollback, destination lock contention, grid runtime and browser acceptance not executed. Phase06 must not execute SQL01 or silently include it in canonical setup. Apply disabled.

- D050: Phase06 fresh Apply test-only source integrated, default disabled. Actual native generator/target builds and isolated DB/API/browser acceptance remain mandatory before activation. No production Apply approval.
- D051: Managed shared region reconciliation, partial dependency-safe rollback, automatic retirement/relocation, fresh reviewed ZIP export and automatic safe snapshot/staging retention remain deferred. Full rollback requires unchanged source/state, reverse later operations first.
- D052: Historical HRMS path-policy inventory test fails unchanged; stale UI mock fixed. Native failure injection, recovery, concurrency, full ownership/Apply/Rollback and Department/new module pilots remain pending.

## Phase 06X Batch 01 refinement
D029 now permits only exact nullable text EmptyValue:null and registered NullableNumericOption positive INT dropdown source; other adapters/settings stay deferred. D010 remains blocking for dynamic membership. Department missing registered RowVersion and Category length, Country pattern/uppercase policy, State/City parent validation, scoped uniqueness, ManageActionKey/lockParent and City loading discrepancy require review. Native all-module comparison and live Designer roundtrip are pending. Phase 07 cleanup remains held.

## Phase 06X Batch 02 — Skill source checkpoint (2026-12-03)
- D053: Static string JSON collection candidate implemented for MCB/MSL with explicitly registered non-null NVARCHAR, literal empty-array default, separate logical field, bounded static distinct options. Apply blocked by review note until actual native render/compile, retained parser compatibility, and semantic comparison. Independent max lower than option membership, dynamic membership, nullable collection and other advanced policies remain deferred. Production metadata missing physical length and parent/control layout identities must be registered by approved workflow; fixture IDs are not production IDs.
- D054: Exact AR02 validation message/error precedence, culture-dependent reference sorting versus ordinal canonicalization, generated DTO/wire and repository equivalence, shared registration/retained parser compile, and live CRUD/grid/UI checks pending. Keep authored Skill until accepted.
- D055: Employee specialty sections, linked account provisioning/security, file references, notifications, preview/search, related grids/popups, exact temporal/numeric and advanced option policies remain authored; no automatic generation activation. Audit separately.

## Phase 06X Batch 03 — generic controls source checkpoint
- D056: Nullable boolean RAD via explicit static true/false/null string option keys and generic typed adapter; local source-free creatable text CMB with exact RetainCurrentOption; JSE via existing BsTextAreaControl and object/array server validation. Native render/compile and live binding acceptance pending. Do not release Apply on source-only results.
- D057: Explicit non-key BIGINT and DECIMAL/NUMERIC exact-number string wire preview with typed CLR storage, strict JSON string parsing, precision/scale and range checks. Only registered precision up to 28, no guessed bounds/default/format. Existing reference BIGINT storage must be explicitly registered with integer DataType; wire remains string. Native DTO, reader, target build, retained parser and SQL validation pending. No BIGINT PK expansion.
- D058: Employee temporal writes and meeting field pairing, AppChoices numeric adapters, lookup and cascading membership/actions, source-specific currency formatting, RowVersion and missing registered storage IDs remain open. Complete fixture is not committed or native-ready. Basic CRUD goal supersedes exact reference parity but not mandatory SQL/security/concurrency or developer-owned source protection. Related grids, popup generation and Relationship Designer remain held.

- D059: ISO DATE, TIME with explicit scale, and explicitly local DATETIME2 with explicit scale source support implemented. Native generated validation and parameterized SQL conversion acceptance pending. Other datetime/instant/offset policy and meeting-pair validation remain open.
- D060: Numeric AppChoices/Lookup adapters, option columns, parent dependencies, existing actions and reset setting emitted from reviewed schema; malformed/cyclic bindings rejected. Actual TS framework probes passed against projected seed fields, not C# output. Native generation, live UI and Apply acceptance pending.
- D061: Explicit AppColumnProperties WritePolicy.Reference and ChoiceSelection opt-in implemented; existing prior-inactive-nondeleted validator reused. Currency, TimeZone and Manager reference contracts remain unresolved; D010 retained where no approved policy. No inferred SQL relationship or fabricated production identity.

- D062: Basic CRUD explicit `WritePolicy.DatabaseForeignKey:true` for independent INT entity options whose existing FK is confirmed; SalaryCurrencyId, MeetingTimeZoneId, ManagerEmployeeId supplements use actual IDs. No SQL introspection or generated target query; parameterized writes and existing SQL FK/CHECK constraints retained. Existing authored active/self-manager/cycle rules and ownership protected. Group/cascade policies cannot be replaced by this policy. Native build/render and isolated SQL acceptance pending, Apply review remains. RowVersion metadata still missing.

- D063: Employee basic scaffold offline fixture, metadata normalization and read-only GUID projection; native rendering/build/CRUD verification pending. Owner explicitly holds Employee RowVersion registration and live metadata Save/Reload. No production identity invention, no replacement of authored Employee and no Apply authorization. Test-only positive layout identities and offline revision marker must never be used as production metadata.
