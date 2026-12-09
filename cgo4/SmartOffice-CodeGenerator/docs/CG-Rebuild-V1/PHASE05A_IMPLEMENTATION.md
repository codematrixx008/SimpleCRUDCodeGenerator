# Phase 05A implementation outcome

Current source checkpoint: 21/23; no ZIP. Source implementation is preview-only against AC01; not production acceptance. The original audit remains intact.

## File-specific adoption
| File | Actual change | Legacy reference |
|---|---|---|
| CodeGeneration/Metadata/GenerationMetadata{,Builder}.cs | Saved ShowInMenu/SortOrder, deterministic EntityKey/GridKey | DesignerPage and existing entityList naming |
| CodeGeneration/Output/SharedRegistrationComposer.cs | Read-only additive sidebar and paired grid candidates, identity/region/anchor guards, locale checks, DI readiness, module audit reuse, diagnostics | StandardModuleWorkspaceIntegration.Compose/Patch, GeneratedModuleAudit.Extend |
| CodeGeneration/Engine/ModuleCodeGenerator.cs | One render, shared composition before staging; original/dependency hash checks, second committed App snapshot, fingerprint | WorkspaceGenerationSource and existing source reader |
| CodeGeneration/Output/StagingFileWriter.cs, WorkspaceModelPreview.cs | Combined manifest, shared decisions and fingerprint | Existing staging/comparison contracts |
| Controllers/FreshModelPreviewController.cs | Workspace-aware preview, active revision checked again | Existing setup/validation |
| ReactTokenBuilder.cs, R02/R06/R12 | Shared constant import/key across search, list and cache | AC01 module/List/Queries files |
| FreshModelPreviewDialog.tsx, model and CSS | Shared candidates in existing tree; decisions/dependencies in expandable review panel; no Apply | Approved split view |
| tests/CodeGenerator.Rebuild.Phase01/SharedRegistrationChecks.cs and Program.cs | Native tests against disposable AC01 copy and synthetic metadata; NOT executed here | Historical workspace fixture patterns |
| scripts/test-rebuild-shared-registration.cjs and updated source probes | Offline syntax/JS grid oracle and source guards; prior numeric-grid test expectations revised to central constants | Existing test harness |

## Capability dispositions S01–S38 (implementation versus preserved)
- S01: Source connected: same fresh workspace generation operation, combined staging.
- S02: Preserved, no React companion registry.
- S03: Preserved, no DI companion registry.
- S04: Preview requires 14 React + 7 backend files; dependency activation still blocked; counts are not compile acceptance.
- S05: New additive menu candidate and exact existing registration reuse.
- S06: New visibility uses saved ShowInMenu; existing authored visibility preserved with review note.
- S07: Preserve related workspace policies.
- S08: Existing routing framework reused; no new router registry.
- S09: Existing R02/R13 lazy loader retained; native integration pending.
- S10: Conservative literal identity scan; computed/structural identities pending.
- S11: Bounded checked top-level ID reads; full runtime collision acceptance pending.
- S12: Paired runtime GridId proposal, saved value only.
- S13: Paired declaration, disagreement and duplicate checks.
- S14: Preserve alternate local grid registry as historical.
- S15: R02/R06/R12 central references implemented.
- S16: Existing RTK pattern retained; literal endpoint collision probe, dynamic coverage pending.
- S17: MVC anchors checked; no per-controller patch.
- S18: Existing DI candidate unchanged; new DI blocked with B05/B07.
- S19: Preserve split aliases for future review.
- S20: Preserve lookup registration.
- S21: Preserve manage/parent context.
- S22: Inspect en/hi, detect duplicate/malformed JSON, reuse; unknown labels reported; no invented translations or unapproved locale merge.
- S23: Reuse existing trusted AC01 additive audit helper; authored deviation conflicts.
- S24: Repository architecture smoke held.
- S25: Unique anchors/paired markers, exact matching regions reused; any changed matching managed block conflicts, no ancestor-based overwrite until Phase06.
- S26: Existing matching module preview allowed; existing module.ts/ids.ts lacking registration blocks new menu candidate; no ownership adoption; complete occupied-path checks at Phase06.
- S27: Use WorkspaceSourceReader, WorkspacePathValidator and allowlist; literal identity check only, full symbol graph deferred.
- S28: Capture host hashes and fingerprint, re-read and recompose, check metadata snapshot and active workspace; no apply authority.
- S29: Phase06 three-way merge preserved.
- S30: Phase06 apply/backup/rollback preserved.
- S31: No retirement, partial generation never remove.
- S32: Grid Export explicitly reviewed only; no permission grant.
- S33: OpenAPI review deferred.
- S34: Program.cs not modified; authorization retained.
- S35: SQL deferred to 05B.
- S36: Historical Department review preserved.
- S37: Specialized features preserved, no generation.
- S38: Saved title/label used for new entry; generic existing Menu icon; append-only; explicit reorder and authored changes deferred.

## Decisions and limits
- Current target is AC01 only, no assumption that the upcoming baseline is the same. New registered modules need both held backend implementations and actual target acceptance.
- The existing authored Department entry and DI are reused if identities match; metadata differences in existing menu preferences are not applied. No metadata table changes.
- Blocked/conflict registrations are listed in the shared decisions panel, not emitted as writable staged artifacts. Only safe proposed/reused candidates appear in the physical tree.
- No new security policies, automatic translations, module-specific generator, SQL execution, or target writes. Source scanning recognizes known AC01 literal forms, not arbitrary TypeScript/C# syntax. Host freshness checks are not atomic locking.
- Native .NET/Scriban execution and full target build are mandatory next gates.
