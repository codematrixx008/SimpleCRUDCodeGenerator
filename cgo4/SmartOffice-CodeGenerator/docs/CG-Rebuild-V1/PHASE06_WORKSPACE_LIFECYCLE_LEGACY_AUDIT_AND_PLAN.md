# Phase 06 — Workspace lifecycle: legacy capability audit and implementation plan

Status: **Audit only; implementation not started.** Basis: actual cumulative Phase 05B source in `phase01b_work/SmartOffice-CodeGenerator`, active AR02 contract, approved Sample B. Previous 23 individual templates + shared composition + optional SQL01 remain preview-only. No target files, database rows, generator code or existing test expectations changed in this audit. No ZIP produced.

## 1. Scope and locked decisions
- Single App-only generator. Reuse existing workspace infrastructure; do not revive old production generator or generate static framework.
- Final Save commits database metadata; Generate reviews committed state; Apply explicitly approved filesystem writes only. Database SQL never executed by Apply or Rollback. Metadata save is not rolled back by file rollback.
- Selected target is authoritative for comparison, not embedded AR02. New project exact-copy bootstrap remains distinct from business generation in Existing mode.
- All paths derived server-side; selected IDs are not paths or source bodies. First activation only on disposable AR02 clone, after native render/build/SQL/browser readiness gates. No automatic overwrites of authored modules; explicit ownership decision needed for Department reference pilot. Default to coherent whole-module change set initially, optional SQL01 reviewed independently. No automatic retirement or implicit relocation.

## 2. Actual pipelines and cutover boundary
Fresh: `FreshModelPreviewController.Preview` -> `ModuleCodeGenerator.GenerateWorkspacePreviewAsync` -> `GenerationMetadataReader.ReadAsync` -> `GenerationMetadataBuilder.Build` -> `RenderAsync` (23 templates) -> `SharedRegistrationComposer.Compose` + `CommittedMetadataSql.Build` -> `WorkspaceModelPreview.Compare` -> host/metadata revalidation -> `StagingFileWriter.WriteAsync` -> `WorkspaceModelPreviewResult` -> `FreshModelPreviewDialog`. Current response contains original/generated content+hashes, notes, decisions, fingerprint, workspace revision. `CanApply=false` on server and literal `canApply:false` in TS; client even rejects response not false. No server-retained approval record, change IDs, ancestry or dependency enforcement. Staging manifest is not an approval token; per-run GUID directory and `.pending` rename provide complete staging, not transaction history.

Legacy: `WorkspaceGenerationController.Preview` -> `WorkspacePreviewService.PreviewAsync` -> `IWorkspaceGenerationSource.RenderAsync` (old plan) -> artifact plan validation, manifest/snapshot, three-way comparison, dependencies, syntax validation -> `WorkspacePreviewCache.Add` -> change set. `ResolveAsync` validates merge, supersedes preview. `WorkspaceChangeApplyService.ApplyAsync` -> lock, recovery, replay check, `RevalidateAsync`, selection/dependencies, manifest preparation, `WorkspaceBackupService.Preflight/Prepare`, `WorkspaceTransactionExecutor.Apply/Commit`, cache release. `WorkspacesController` history, recovery and rollback endpoints -> `WorkspaceRollbackService` -> same backup/executor. Old `RevalidateAsync` rerenders legacy plan; it cannot be used unmodified for fresh preview. `AR02_PREVIEW_ONLY` guard in Apply explicitly blocks Existing AR02; do not remove until fresh-only route/policy, validation and native acceptance are ready. `Ac01GenerationModeFilter` blocks historical Dec01 department review/apply routes; historical UI/API mock success is not proof of usable AR02 endpoint. Preserve bootstrap separately.

## 3. Capability register
ADOPT = reuse existing behavior; ADAPT = retain concept but change interface/policy for fresh AR02; PRESERVE = keep historical capability documented, inactive in current scope; DEFER = approval or runtime gate required. Source paths below relative to project root. Availability refers to inspected source, not proof of successful native execution.

| ID | Existing capability | Source / method | Fresh decision and gap |
|---|---|---|---|
| W01 | Selected workspace, project identity and revision | Server/Projects/WorkspaceService.cs; LocalWorkspaceSetupService.cs | ADOPT active AR02 Existing; recheck before apply, not just preview |
| W02 | Development/loopback/origin filesystem gate | Server/Services/WorkspaceAccessFilter.cs | ADOPT on every preview/resolve/apply/history/recovery endpoint |
| W03 | Path root registration and protected generator root | Server/Projects/WorkspacePathValidator.cs: Root/CandidateRoot | ADOPT; reject overlap, absolute escape, device path |
| W04 | Case aliases, symlinks/reparse points, containment | WorkspacePathValidator.cs: CheckAncestors/ResolveCandidate | ADOPT; recheck during writes; external TOCTOU not eliminated |
| W05 | Closed artifact area/extension policy | Server/Generation/Registry/ArtifactFilePolicy.cs | ADOPT broad validation plus narrow fresh ownership allowlist |
| W06 | UTF-8/BOM/CRLF and byte hashing | Server/Output/Diff/WorkspaceSourceReader.cs: Read/Decode/Encode | ADOPT; invalid encoding, mixed newlines rejected; retain exact bytes |
| W07 | Fresh single snapshot, render, stage | Server/CodeGeneration/Engine/ModuleCodeGenerator.cs; Output/StagingFileWriter.cs | ADAPT return typed candidate bundle before writing; no second engine |
| W08 | Plan integrity and artifact collision | Server/Generation/Services/WorkspacePreviewService.cs: PreviewAsync | ADAPT stable fresh artifact identity, expected catalog, path/content hashes |
| W09 | Preview cache with expiry, capacity, supersession | WorkspacePreviewService.cs: WorkspacePreviewCache | ADAPT reuse retention mechanism with fresh context; current 20 minute view expiry |
| W10 | Server exact generated and proposed bytes | WorkspacePreviewService.cs: RetainedWorkspacePreview | ADAPT avoid client paths/bytes on Apply; separate reviewed merge endpoint |
| W11 | Ownership manifest and portable project identity | Server/Projects/WorkspaceManifestStore.cs; WorkspaceManifest.cs | ADAPT fresh stable IDs; BaseCopy vs Generated; existing authored source remains unowned |
| W12 | Generated ancestor content-addressed snapshots | Server/Projects/GeneratedSnapshotStore.cs | ADOPT verify hashes and capacity; never use BaseCopy as generated ancestor blindly |
| W13 | Create and Update classification | Server/Output/Diff/ThreeWayComparisonService.cs: Compare | ADOPT map to New/Modified in Sample B |
| W14 | Untracked and explicit adoption | ThreeWayComparisonService.cs; WorkspaceChangeApplyService.cs | ADAPT protect static Department and authored files; exact equal unowned file not adopted automatically |
| W15 | DeletedExternally and explicit recreation | ThreeWayComparisonService.cs; WorkspaceChangeApplyService.cs | ADOPT require explicit review |
| W16 | PreserveDeveloperChange | ThreeWayComparisonService.cs | ADOPT when generator unchanged; default keep authored bytes |
| W17 | Bounded non-overlap three-way merge | ThreeWayComparisonService.cs: Edits/Overlaps | ADOPT for eligible text; LCS cap 4 million cells, ambiguous boundaries conflict |
| W18 | Manual reviewed merge, new approval fingerprint | WorkspacePreviewService.cs: ResolveAsync | ADAPT fresh preview; exclude SQL/shared patches/binary; validate size/syntax |
| W19 | Syntax validators | Server/Output/Validators/WorkspaceSourceValidator.cs | ADOPT Roslyn, trusted TS parser, JSON/XML, SQL validator; not semantic build |
| W20 | No arbitrary target scripts executed by validation | WorkspaceSourceValidator.cs: RunTypeScriptAsync | ADOPT trusted generator script only, timeout 15s |
| W21 | Metadata/plan and dependency staleness | WorkspacePreviewService.cs: RevalidateAsync | ADAPT rerender fresh App-only snapshot and compare all output/read-set hashes; no legacy renderer |
| W22 | Host fingerprint and registration diagnostics | Server/CodeGeneration/Engine/ModuleCodeGenerator.cs; Output/SharedRegistrationComposer.cs | ADAPT persist host inventory and structured blockers; recompose against current host |
| W23 | Dependency selection | WorkspaceChangeSet.cs: RequiredChangeIds; WorkspaceChangeApplyService.cs | ADAPT enforce module closure and shared atomic groups; fresh catalog lacks required edges |
| W24 | Shared controlled patches | Server/Generation/Services/StandardModuleWorkspaceIntegration.cs: Compose/Patch | ADAPT use fresh composer; track shared identity by file and module region, do not overwrite unrelated changes |
| W25 | Whole-file SQL review, no merge | WorkspacePreviewService.cs: ResolveAsync; WorkspaceChangeApplyService.cs | ADAPT SQL01 exact file only, no execution; optional independent apply |
| W26 | Fresh SQL01 path | Server/CodeGeneration/Output/CommittedMetadataSql.cs: PathFor | ADAPT narrow path allowlist database/Review/GeneratedMetadata/page-<id>-grid-<id>.sql |
| W27 | Approved selections and resolution validation | WorkspaceChangeApplyService.cs: ApplyAsync | ADAPT unknown/duplicate IDs, unreviewed merge, KeepCurrent, dependency enforcement; server-only data |
| W28 | Exclusive per-root lock | Server/Projects/WorkspaceLockManager.cs: AcquireAsync | ADOPT 15s in-process gate + file handle in generator App_Data; not protection against external editors/other installations |
| W29 | Idempotency and replay protection | WorkspaceChangeApplyService.cs; WorkspaceRollbackService.cs | ADOPT transaction ID + request hash; same committed receipt, reject changed request |
| W30 | Preflight capacity and expected hashes | Server/Output/Writers/WorkspaceBackupService.cs: Preflight | ADOPT before target/state writes; validate snapshots and paths |
| W31 | Hierarchical before/after backup | WorkspaceBackupService.cs: Prepare | ADAPT existing GMG/Department scope path rules for fresh; preserve directory hierarchy |
| W32 | Journal states and blob integrity | Server/Output/Writers/WorkspaceTransactionJournal.cs | ADAPT scope allowlist, hash checks, state/history limits; use same journal schema if viable |
| W33 | Per-file atomic replace and recovery | Server/Output/Writers/WorkspaceTransactionExecutor.cs: Apply/Replace | ADOPT not filesystem-wide atomic; recheck each hash, recovery if interrupted |
| W34 | Recovery preflight and conflict protection | WorkspaceTransactionExecutor.cs: Recover/RecoverPending | ADOPT before/after comparison, all needed backup hashes first; third hash blocks |
| W35 | Portable manifest update in transaction | WorkspaceChangeApplyService.cs: AddState | ADAPT project.json + manifest.json journaled; snapshot writes occur before journal, orphan retention review |
| W36 | History API and receipt | Server/Controllers/WorkspacesController.cs: History; WorkspaceChangeSet.cs: WorkspaceReceipt | ADOPT show create/update/skip/retire and build status; distinguish not requested |
| W37 | Rollback preview/fingerprint | Server/Output/Writers/WorkspaceRollbackService.cs: PreviewAsync | ADAPT active workspace and newer edits protected; read-only preview |
| W38 | Exact restore and absence restore | WorkspaceRollbackService.cs: ApplyAsync | ADOPT restore original bytes/delete transaction-created files only |
| W39 | Selective rollback and manifest reconstruction | WorkspaceRollbackService.cs: ApplyAsync | ADAPT dependency groups; current GMG partial selection warning insufficient; assumes manifest operation exists |
| W40 | Retirement of obsolete split repository contracts | Server/Generation/Services/GeneratedArtifactRetirement.cs: Inspect | PRESERVE narrow historical policy; no general deletion from absent output |
| W41 | Explicit registry scan/relocation | Server/Projects/WorkspaceRegistryService.cs: Scan/ApplyAsync | PRESERVE; fresh IDs and overrides not aligned; no implicit relocation |
| W42 | Exact Base bootstrap | WorkspacePreviewService.cs; WorkspaceChangeApplyService.cs | ADOPT unchanged distinct AR02 New flow; BaseCopy not writable business output |
| W43 | Existing flat selection and conflict UI | src/components/generation/WorkspaceSyncPanel.tsx; WorkspaceConflictReview.tsx | ADAPT behaviors into approved fresh split view; not second visible workflow |
| W44 | Existing history/recovery/rollback UI and API | src/api/workspaceApi.ts; WorkspaceSyncPanel.tsx | ADOPT connectivity; extend current dialog or shared panel, no legacy generation call |
| W45 | Legacy Department-specific exact policy | Server/Generation/Services/DepartmentWorkspaceApplyPolicy.cs; DepartmentWorkspaceApplyService.cs | PRESERVE historical reference; no hardcoded pilot registration in fresh flow |
| W46 | Download ZIP of reviewed plan | WorkspaceGenerationController.cs: Download | PRESERVE optional later; requires fresh retained bytes, not legacy render |
| W47 | Capacity/retention | Server/Projects/WorkspaceCapacity.cs; GeneratedSnapshotStore.cs; WorkspacePreviewCache | ADAPT enforce max 4000 artifacts, 4096 operations, 128MB plan, 256MB snapshots, max 16 previews by defaults; staging cleanup separate |
| W48 | Native lifecycle and crash fixtures | tests/CodeGenerator.Generation.Tests/WorkspaceLifecycleChecks.cs; GmgPhaseThreeWorkspaceChecks.cs | ADAPT reuse fixture patterns on disposable AR02; SDK missing |

## 4. Status behavior and explicit decisions
| Legacy status | UI | Default |
|---|---|---|
| Create | + New | Select only with dependency group |
| Update | M Modified | Review, tracked update |
| Unchanged | ✓ Same | No write; no implicit ownership |
| Untracked | M — Adoption required | Not selected; explicit opt-in or preserve |
| PreserveDeveloperChange | Developer edit | Keep current |
| DeletedExternally | Recreate review | Block automatic recreation |
| Merge | M — Reviewed merge | Require explicit UseMerged, validated content |
| Conflict | ! Conflict | Resolve, keep or exclude complete group |
| Retire | − Remove | Disabled for Phase06 initial release; future explicitly owned retirement |
| Blocked | ! Blocked | No apply for affected group |

Examples: base Department model from AR02 may be identical or different; neither status alone establishes ownership. Existing BaseCopy cannot silently become Generated, because AR02 contains static framework and static modules. Explicit approved pilot conversion must preserve originals; if user only wants comparison no ownership changes. Shared sidebar/grid pair are controlled patches not whole-file merges; region hashes and original host hash retained. For new module, complete dependency closure across all module files, required runtime/type catalog pair, sidebar/DI and required references. Optional SQL01 does not gate local CRUD by its mere presence; if SQL01 missing because saved metadata invalid, underlying metadata blocker must still gate writes. Never permit a blocked generated repository/service stub to be applied by simply ignoring warning text.

## 5. Critical gaps and proposed resolution
| Gap | Evidence in current source | Required change / acceptance |
|---|---|---|
| G01 | Fresh only New/Modified/Unchanged, `CanApply=false` | Retained review plan with real statuses and structured eligibility |
| G02 | Legacy RetainedWorkspacePreview depends on WorkspacePreviewRequest/ProjectGenerationResult | Common immutable apply contract; fresh adapter or discriminator; never call legacy renderer during fresh revalidation |
| G03 | Legacy Apply AR02_PREVIEW_ONLY | Keep guard on historical endpoint; introduce fresh-specific eligibility after native gates |
| G04 | Fresh manifest is staging only | Stable module+template identity, stable shared-file identity, SQL page/grid identity; explicit migration/adoption if legacy ID differs; reject collision |
| G05 | Old manifest reader enforces GMG AllowsPath; BaseCopy has no generated snapshot | Validate ownership transition separately; preserve pinned baseline and original bytes; no missing ancestor guessing |
| G06 | GMG AllowsPath excludes SQL01 review directory; backup/journal/blob validation uses same old rules | One narrow fresh policy across manifest, backups, journal recovery, rollback; no broad database write allowance |
| G07 | Fresh notes and registration decisions lack per-file enforced change groups | Structured blockers with severities, dependency graph, group closure; select only approved coherent sets |
| G08 | Fresh fingerprint does not provide durable server approval bytes, expiry or manifest hash | Cache retained bytes, metadata/read-set/manifest fingerprint, revision, expiry; supersede on merge; recheck active workspace |
| G09 | Fresh staging hash raw UTF8 vs target-encoded comparison hash | Retain actual encoded byte hash for approval, apply and ancestry; staging raw hash explicitly separate |
| G10 | Shared composer recomposes host read set but no fresh apply ownership region reconciliation | Store shared ownership/region revisions; require exact host hash, preserve other modules and authored content |
| G11 | Fresh preview validates host at end, but no recheck at Apply | Re-read committed snapshot, renderer/catalog/host/read-set/current hashes and manifest before transaction; reject stale; apply only exact retained bytes |
| G12 | Legacy partial rollback reconstructs manifest assuming one manifest operation | Handle no-change manifest and later unrelated history; check current ownership, dependent files/groups; first release full coherent operation only |
| G13 | Snapshot writes precede journal; per-file replace not global atomic | Capacity preflight, pending/recovery journal, orphan snapshot cleanup policy; verify interrupted/corrupt backup behavior |
| G14 | Fresh UI checks literal false and lacks change selection/history | Extend approved split view with folder/file checkbox, required selection, review, receipt/history and rollback; no duplicate generation window |
| G15 | Staging GUID runs no expiry cleanup in writer | Bounded retention, cleanup only unreferenced staging; never remove history or ancestors indiscriminately |
| G16 | Existing AR02 metadata, compiler, refetch/write blockers remain | Native generation/build and live acceptance on disposable clone before production Apply; don't mistake parse for compile |
| G17 | Old bootstrap guard tests use outdated module mocks | Fix test double/expected contract after independent review; no suppressing failures |
| G18 | Existing full source-copy vs business output policy | Keep bootstrap route separate; prohibit legacy generation and broad framework changes; final single engine cutover Phase07 |

## 6. File-wise change plan
| File(s) | Proposed action |
|---|---|
| Server/CodeGeneration/Engine/ModuleCodeGenerator.cs | Extract side-effect-free fresh candidate generation/read set from current preview; reuse once for preview and validation rerender |
| Server/CodeGeneration/Output/WorkspaceModelPreview.cs | Extend to common change contract with ancestry, dependencies, blocked eligibility; keep UI DTO adapter |
| Server/CodeGeneration/Output/SharedRegistrationComposer.cs | Explicit ownership/patch region evidence and structured activation blockers; paired grid registration group |
| Server/CodeGeneration/Output/StagingFileWriter.cs | Retention and separate raw vs applied byte hashes; not write authority |
| Server/CodeGeneration/Engine/TemplateCatalog.cs | Stable artifact IDs and dependency declarations; no module hardcoding |
| Server/CodeGeneration/Output/CommittedMetadataSql.cs | Retain review-only SQL and exact path; optional artifact policy |
| Server/Generation/Services/WorkspacePreviewService.cs | Reuse cache + comparison/validation logic, extract fresh-specific revalidation strategy; legacy bootstrap unaffected |
| Server/Output/Models/WorkspaceChangeSet.cs | Extend typed review context/eligibility/group evidence; exact selected IDs |
| Server/Projects/WorkspaceManifestStore.cs; WorkspaceManifest.cs | Fresh ownership policy/version migration only if required; no BaseCopy silent adoption |
| Server/Generation/Services/StandardModuleWorkspaceIntegration.cs | Keep historical policy; introduce central narrow fresh policy rather than extend arbitrary old GMG writes |
| Server/Output/Writers/WorkspaceChangeApplyService.cs | Reuse transaction orchestration; fresh retained preview only, readiness and dependency gates |
| Server/Output/Writers/WorkspaceBackupService.cs; WorkspaceTransactionJournal.cs | Reuse hierarchical backups; recognize validated fresh scope/paths and blob names |
| Server/Output/Writers/WorkspaceRollbackService.cs | Coherent rollback group and ownership state, later-edit/no-manifest-operation handling |
| Server/Output/Writers/WorkspaceTransactionExecutor.cs; WorkspaceLockManager.cs; GeneratedSnapshotStore.cs; WorkspaceSourceReader.cs; WorkspaceSourceValidator.cs | Reuse first; change only proven gaps |
| Server/Controllers/FreshModelPreviewController.cs | Fresh resolve/apply routes or common verified adapter; active workspace identity check |
| Server/Controllers/WorkspacesController.cs | Reuse history/recover/rollback; active target/scope checks for fresh actions |
| src/models/generation/FreshModelPreview.ts; src/api/freshModelPreviewApi.ts | Typed preview identity/expiry, resolution/apply; never send target paths or source bytes for Apply |
| src/components/generation/FreshModelPreviewDialog.tsx; freshModelPreview.css; src/model/freshModelPreview.ts | Sample B tree selection, status, conflict review, grouped approval and stale UI reset |
| src/components/generation/WorkspaceConflictReview.tsx; GeneratedCodeDiff.tsx; WorkspaceSyncPanel.tsx; src/api/workspaceApi.ts | Reuse reviewed merge/diff/history/rollback behavior; avoid second Generate flow |
| tests/CodeGenerator.Generation.Tests/WorkspaceLifecycleChecks.cs; GmgPhaseThreeWorkspaceChecks.cs; tests/CodeGenerator.Rebuild.Phase01/Program.cs; scripts/test-fresh-model-preview.cjs | Extend or new focused fresh lifecycle fixtures; retain historical test expectations |

## 7. Sequential implementation gates

### 06A — Fresh approval foundation
- P01: Freeze checkpoint; hash source and AR02 reference.
- P02: Introduce typed candidate/approval contract.
- P03: Stable IDs and narrow policy, SQL01 path.
- P04: Retain exact encoded bytes, preview cache and expiry.
- P05: Classify manifest/BaseCopy/untracked/owned.
- P06: Structured readiness and dependency groups.

### 06B — Comparison and review
- P07: Reuse three-way comparison and snapshot reader.
- P08: Enforce exact controlled shared patches.
- P09: Manual merge only eligible text, new fingerprint.
- P10: Validate content and reference paths.
- P11: Revalidate metadata/host/manifest/output hashes.
- P12: Extend Sample B UI with selections and conflict controls.

### 06C — Apply and backup
- P13: Fresh-only route, active workspace and AR02 gate.
- P14: Lock + recover pending + transaction replay.
- P15: Verify selected IDs, group closure and readiness.
- P16: Syntax validation, capacity preflight, hash recheck.
- P17: Prepare exact hierarchical before/after backups and journal.
- P18: Apply retained bytes, journal manifest/state, commit and receipt.
- P19: No SQL execution, no automatic build scripts, no retirement.

### 06D — History and rollback
- P20: History and receipt connectivity.
- P21: Rollback preview with current hash and dependency groups.
- P22: Restore original bytes/remove newly created files.
- P23: Restore matching ownership without reverting later unrelated work.
- P24: Recover pending and protect third-party edits.
- P25: Retention review and staging cleanup.

### 06E — Acceptance
- P26: Run focused mock/static checks.
- P27: Native C#/Scriban and real generated React/.NET compile on disposable AR02.
- P28: Isolated SQL metadata + CRUD/browser tests.
- P29: Failure injection and restart recovery.
- P30: Department explicit ownership pilot + new standard module.
- P31: Verify base/framework untouched; release Apply only after gates.

## 8. Proposed acceptance matrix (not executed)

### Preview/ownership
- T01: Preview creates no target/state files.
- T02: Exact new path New.
- T03: Owned unchanged Same.
- T04: Owned clean update Modified.
- T05: Untracked existing file requires adoption.
- T06: Equal untracked file not adopted.
- T07: BaseCopy static file protected.
- T08: Explicit pilot conversion on clone.
- T09: External deletion requires recreation.
- T10: Wrong artifact ID/path collision rejected.
- T11: Case alias/symlink/escape rejected.
- T12: SQL01 narrow path allowed, unrelated SQL refused.

### Staleness/merge
- T13: Metadata revision changed after preview.
- T14: Metadata content changed despite same revision.
- T15: Target root or active revision changed.
- T16: Host file changed.
- T17: New colliding host identity appears.
- T18: Manifest changed.
- T19: Template content changed.
- T20: Preview expired/restarted.
- T21: Unknown/duplicate selected IDs.
- T22: Disjoint merge preserves developer edits.
- T23: Overlap requires conflict.
- T24: Developer-only change kept.
- T25: Reviewed merge new fingerprint.
- T26: SQL/shared manual merge denied.
- T27: BOM/CRLF exact preserved.

### Apply/dependencies
- T28: New module complete closure.
- T29: Missing required dependency rejected.
- T30: Grid runtime/types pair atomic.
- T31: DI and backend group complete.
- T32: Blocked B05/B07 generated write stub not applied.
- T33: Registration conflict blocks group.
- T34: Optional SQL01 copied as file only.
- T35: SQL01 missing prerequisite diagnosed.
- T36: KeepCurrent cannot bypass required group.
- T37: Same transaction retry returns receipt.
- T38: Different request same ID rejected.
- T39: Two workspaces isolated.
- T40: Concurrent apply lock.
- T41: Capacity failure before writes.
- T42: Syntax invalid rejected.
- T43: No framework/static unrelated mutation.

### Recovery/rollback
- T44: Before/after backup exact hash/hierarchy.
- T45: Inject failure after first file.
- T46: Cancellation mid-apply.
- T47: Restart pending recovery.
- T48: Third-hash edit protected.
- T49: Corrupt backup detected before restore.
- T50: Rollback restores exact originals.
- T51: Rollback removes newly created file only.
- T52: Rollback conflicts if file changed later.
- T53: Later unrelated module stays.
- T54: Manifest ownership restored.
- T55: No manifest-change transaction handled.
- T56: Rollback replay idempotent.
- T57: Partial dependency-breaking rollback blocked.
- T58: No automatic database rollback.
- T59: No retirement from omitted generated file.

### Integrated regression
- T60: Department 23 templates + shared + SQL01 native render.
- T61: New standard module real build.
- T62: Repeated generation after Apply unchanged.
- T63: R05 move and R09 binding regression.
- T64: Grid width changes SQL01 only as applicable.
- T65: Actual AR02 SQL/API CRUD and browser.
- T66: Phase05B SQL reviewed manually on isolated DB.
- T67: Legacy bootstrap remains exact source-copy.

Total: 67 planned scenarios; all pending fresh native acceptance. 31 sequential tasks.

## 9. Actual tests in this audit
- `node scripts/test-fresh-model-preview.cjs`: PASS, compiled TS tree and split diff, 23 Department paths, combined registration example, SQL01 example; not actual C# generation.
- `node scripts/test-generation-diff.cjs`: PASS, reconstruction/newline/repeated-line/size-limit.
- `node scripts/test-dec01-workspace-review-ui.cjs`: PASS, mock HTTP/hooks, historical review and apply payload; not AR02 endpoint execution.
- `node scripts/test-hrms-workspace-ui.cjs`: FAIL, `isHrmsBaseContract is not a function`. Test doubles export only HRMS_BASE_CONTRACT while actual module exports helper. Strong source evidence of stale mock; other assertions not reached and may also require review. No fix during audit.
- `node scripts/test-workspace-lifecycle.cjs`: BLOCKED, `spawnSync dotnet ENOENT`. Native lifecycle source has tests for explicit adoption, idempotency, merge, exact-byte restore, failure injection, restart recovery, isolation, deletion and relocation. None executed here.
- No live SQL, browser, native build or apply/rollback performed. Existing legacy failures reported earlier remain open, not independently rerun in this audit. Source counts and existing capability references do not assert implementation acceptance.

## 10. Source evidence inventory (SHA-256)
Hashes below are of exact inspected current files. Short references in the register resolve to these paths. This is a selected relevant inventory, not a full source manifest.

| Path | SHA-256 |
|---|---|
| `Server/Controllers/FreshModelPreviewController.cs` | `7889c550771f5ed6986ab56b70c8c95327a9e418624dbb7f2e7733fe0b9934b9` |
| `Server/Controllers/WorkspaceGenerationController.cs` | `7bef8a09a7dc88d86bd108c9c854fa8129b2ca8eac3b0aab9737f5463fbe797f` |
| `Server/Controllers/WorkspacesController.cs` | `80a9a5276571753207a8527b403340fec8847a74ad0f7ef5f12a01e01a8bbfde` |
| `Server/Services/WorkspaceAccessFilter.cs` | `81d15101c554725371d26ba02ad7e987dbff8cca006dac4cbc5b6a268178c4bd` |
| `Server/Generation/Services/Ac01GenerationModeFilter.cs` | `ddfc52505e518df7d7ce2687be2491a98e27c55fa99e2854438d7919be4e9745` |
| `Server/CodeGeneration/Engine/ModuleCodeGenerator.cs` | `228931c7e34b44284860d7e4be5b4f5c841eb062d21500642b670e04178551a6` |
| `Server/CodeGeneration/Engine/TemplateCatalog.cs` | `5d61712d90c96dfaeafed0ed462c4254517aa9bdbe941db80d85315c4b105c8b` |
| `Server/CodeGeneration/Metadata/GenerationMetadataBuilder.cs` | `6ff2040a987d5acc2c9b0960773785885a66c446b1f7d232a9aadbc01c9d3f19` |
| `Server/CodeGeneration/Output/WorkspaceModelPreview.cs` | `3af2af0e853a3ee3a492fdc586abba8cab8bbf041fd8e8030d5a54dccefbc0f7` |
| `Server/CodeGeneration/Output/StagingFileWriter.cs` | `e08472ec1a1bdb6ad403eb8f703e6054b0b2976d0af7a05648ab6bc1e0861d3b` |
| `Server/CodeGeneration/Output/SharedRegistrationComposer.cs` | `6bac46a4f3b811945491e0983e7c27a31b0d0dc5236e936f3a69e17795af68af` |
| `Server/CodeGeneration/Output/CommittedMetadataSql.cs` | `818347800a3237696b1af673507381d5b3d37fa173b2c729020e1ab8f8cb3b28` |
| `Server/Generation/Services/WorkspacePreviewService.cs` | `76dd8e2518d31eb7863c0b04eeb19a5f59aa5f504641eea7e8fcffb4ec5be244` |
| `Server/Generation/Services/StandardModuleWorkspaceIntegration.cs` | `2d2117ddc147ab5dba3bef0334120e2c94897a99b11ad7f92c6695347eae58ba` |
| `Server/Generation/Services/GeneratedArtifactRetirement.cs` | `7eef154019de76ede6d9f308a5ea98da4d5cdf097e5d186fb01123c1b596826e` |
| `Server/Generation/Services/DepartmentWorkspaceApplyPolicy.cs` | `aabc247e3b49ec0182c1408ec35f9bb6a8e2c4c47aad52aa927e00d4ba06e5a6` |
| `Server/Generation/Registry/ArtifactFilePolicy.cs` | `f1c60f4c8da62a47b7daf159640cc0962d66ecf5c96f08cc02e8c919da96a4c9` |
| `Server/Output/Diff/ThreeWayComparisonService.cs` | `7ac70b7cab915e14946b17a71d9fe70a3a2d79ff3a2d8b26251c339bb918796f` |
| `Server/Output/Diff/WorkspaceSourceReader.cs` | `35c27b90fd564d1ada30dbc01cc1e08f401091a59a8972f953bcd47b01cb58fd` |
| `Server/Output/Models/WorkspaceChangeSet.cs` | `3a810c16331d38cb459e260c162fe185f13ee27c29e9a77fe3c17eba2a608e32` |
| `Server/Output/Validators/WorkspaceSourceValidator.cs` | `851b1f3b39d2dad724609b40ce56bde008871ad26ccdb7f621d261aca2f94368` |
| `Server/Output/Writers/WorkspaceChangeApplyService.cs` | `0639adaf840ca168849de0e628af548d11602940bcb85ae573636d66cf77d0d8` |
| `Server/Output/Writers/WorkspaceBackupService.cs` | `275c6e7d718c8525bcff63950f4997b4f4c03cf4c072f8cddf3772b7c69f7936` |
| `Server/Output/Writers/WorkspaceTransactionExecutor.cs` | `60613d197ab492e90048562dd4caed46e4004381d74f4d55b9dccadea78a791a` |
| `Server/Output/Writers/WorkspaceTransactionJournal.cs` | `de57a3f913956fb811897d05d54234115ea468f4b7e74ad3032afe9670edbd8c` |
| `Server/Output/Writers/WorkspaceRollbackService.cs` | `e1a644b28b290d330f04f9be8fda374682890dae61920862b784d666dd71b22f` |
| `Server/Projects/WorkspaceManifestStore.cs` | `6e7feb226d691d7b589602d0f3e713b9e1d08d400f29595b0905b5cbfef2c2a7` |
| `Server/Projects/WorkspaceManifest.cs` | `11499a6eea156c76ec2e1469fa9c68d3362169d91293186c842f415d9e698a70` |
| `Server/Projects/GeneratedSnapshotStore.cs` | `777b659ca8e91e2e2e3460e87bb6c2e80f61e292752ed9fe039bb9d612521ca9` |
| `Server/Projects/WorkspaceLockManager.cs` | `90b33a982be3b732a9722f2d902085d7bb8a7a871b99a62afcef6cd6699bd13b` |
| `Server/Projects/WorkspaceCapacity.cs` | `825192c5704b1b0616c7db28dc2a74f95feebab0e277a94d5bbe70570995a792` |
| `Server/Projects/WorkspacePathValidator.cs` | `ca6fbb1ac56ca053a72abb9bdd8fa579dbddc32c06408c0f962c4dd6f91963d7` |
| `Server/Projects/WorkspaceRegistryService.cs` | `bfc4951746ce67118bb5b5963b6d7dc7700dc55ea1735d4e71cd5aa86c4f6456` |
| `src/components/generation/FreshModelPreviewDialog.tsx` | `8fe2375b3236b04c523ed525543ab6319052ec065769c48b6d9dcb6e3088a35d` |
| `src/components/generation/WorkspaceSyncPanel.tsx` | `5a5d22011c904f083e37efb426dd0646ef525512c4fb96ff4f1c13792366db90` |
| `src/components/generation/WorkspaceConflictReview.tsx` | `649c8a923a7b3ad5a83f26eaf010d377003d9a6f745ff15da8ca42427094eeff` |
| `src/api/freshModelPreviewApi.ts` | `766177c91b43c3abf784bdf0949d5a58e0cb828b1abef069a46abea59e289e85` |
| `src/api/workspaceApi.ts` | `c48a77650ddffe6036c5da95559262d37a37268538e875567dafe3c96b298775` |
| `src/models/generation/FreshModelPreview.ts` | `e84e013b787b5fae963fe4d2c2527fbca86b57fafb684ac55b5853da227f7dab` |
| `src/models/generation/Workspace.ts` | `2734d3e47afaf4d50756ea5c61c9740d9584f316cbf3b51c0d23ec1297da51da` |
| `tests/CodeGenerator.Generation.Tests/WorkspaceLifecycleChecks.cs` | `ffaf68346ddb48ed26faee7138abbd5a2eb9fa10c2cc49f65871accd0cfc6bff` |
| `tests/CodeGenerator.Generation.Tests/GmgPhaseThreeWorkspaceChecks.cs` | `a3554d32a0a17065c89290951cecc3da14fe61f0fd383c745d0786a500c7c19f` |
| `scripts/test-fresh-model-preview.cjs` | `61ca9dfecb8a96046fca1fd6b31fe879b0f57adf067b7cef56789562944e666e` |
| `scripts/test-generation-diff.cjs` | `4b86d766b134828d34ad00966f62a6499962d63f453cdbfeeac3b5fe4bdcedc7` |
| `scripts/test-hrms-workspace-ui.cjs` | `afa86ee414763970475ec05087266f4da5cf62bdf78ca56ce8be87c5219f4a03` |
| `scripts/test-dec01-workspace-review-ui.cjs` | `73cb99c8e16f8ced4972d63cfdf03d1d833f5912a142f39a1cf1182abfad2ecf` |
| `scripts/test-workspace-lifecycle.cjs` | `095c0af71ce8b7572e916b45980551ea9c8d8219e7900509392c92082a90c733` |
| `docs/CG-Rebuild-V1/SEQUENTIAL_PLAN.md` | `95b71cf2536165997df0a1097fbe4524557fdae04a11785e7c31e633440575a8` |

## Final gate
Phase06 audit completed only. Current generation remains preview-only. Phase07 cleanup and Phase08 full regression remain separate. Do not switch on production Apply until the native acceptance results and explicit ownership policy are approved.
