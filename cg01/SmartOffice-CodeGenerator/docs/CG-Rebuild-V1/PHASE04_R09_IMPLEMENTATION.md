# R09 implementation outcome — 2026-12-02

Approved audit retained separately as PHASE04_R09_LEGACY_AUDIT_AND_PLAN.md (29 capability IDs, 9 gaps, 35 tasks and 38 tests). This outcome supplements it; it does not rewrite its historical analysis.

## H01–H35 disposition
| Steps | Implementation / adoption | Status / limitation |
|---|---|---|
| H01–H03 | Shared legacy DetailHook pattern, section membership and non-Id key via existing metadata | Adopted in new DetailHook.sbn and DetailHookTokenBuilder.cs |
| H04–H05 | Safe default subset in FormInitialValues.cs; explicit AppColumns SQL type and default only | Implemented for bit, bounded integer, quoted character values; other defaults omitted and diagnosed D030 |
| H06 | Framework recordVersion adapter from legacy context pattern | Implemented conditionally; non-version collision rejected |
| H07–H11 | Existing FormLayoutMetadata; SectionName and ColumnId, canonical membership, bindable getFields, immutable writable merge | Implemented; no new layout reader |
| H12–H13 | Schema eligibility and write candidates aligned; Partial<FormValues> initial state separated from request and persisted entity | Implemented conservatively; advanced unsupported schema excluded, placeholders retained |
| H14–H17 | Fresh TokenBuilder, query skip with INT bounds, header from searchable registered text field or PK, standard actions | Implemented; mock-tested |
| H18–H20 | Existing create session, whitelisted sparse payload, pending-page registration and created-ID navigation | Implemented; mocked; actual lifecycle pending |
| H21–H25 | Repository edit callback, sparse projection, expectedVersion guard, accepted revision and modern failure feedback | Implemented against existing callback; real refetch/session edge cases gated by D031 |
| H26 | Generic DetailHook.sbn, no legacy target registry | Implemented |
| H27–H30 | R03 initial/form types, R04 schema eligibility, R07 recordVersion adapter, R05 same SectionName and placeholder rules | Implemented/source reviewed; linked native assertions authored |
| H31 | R10–R14 contract review | Existing typed API/provider/query/route/service contracts reused; no changes necessary in this preview; live integration pending |
| H32–H34 | Engine token builder + catalog R09; existing split-view comparison | 19 paths verified; preview read-only |
| H35 | Audit, verification, manifest, tracker and deferred register | Updated |

## Reuse vs preserve
Adopt/adapt A01–A15 and A21/A25/A26/A28: module adapter structure, identity, binding, safe scalar defaults, sparse projection and captured revision, modern feedback, existing framework lifecycle. Preserve A16–A20, A22–A24, A27–A29 as documented in original audit; no implementation of advanced adapter modes, exact number/collections, popup return, related sections or custom operation profiles. Framework draft retention and revision rebase are reused without changes, not independently proven in this environment.

R03 Model.sbn now uses CreateFormValues = Partial<FormValues>; initial values separate from persisted entity. R04 receives only supported schema entries. R05 and R09 share the same SectionName and ColumnId identities; R09 sorts memberships by stable IDs independent of geometry. R07 passes a supplied record adapter if explicit RowVersion is registered. B02/B03 write projections follow the common FormCandidate gate. R10–R14 unchanged. B05/B07 remain on hold, B08/B09 not implemented.

## Run locally
1. Extract to a separate Code Generator folder. Retain existing configured connection/workspace, or configure an isolated DB and disposable AC01 target. Run manual database/61_AppColumns_Sql_Properties.sql if not already applied. No extra migration.
2. `dotnet build Server/CodeGenerator.Api.csproj` and `dotnet run --project tests/CodeGenerator.Rebuild.Phase01 -- --fixture Server`. The native suite expects 19 files. Run `node scripts/test-rebuild-r09.cjs` and `python scripts/test-rebuild-phase03.py` with TypeScript available.
3. Use Start-CodeGenerator.cmd, select the disposable target, Final Save Department metadata, Generate Project, inspect R03/R04/R05/R07/R09 diffs. Move an existing control across sections and repeat; R05/R09 should change while R03/R07/B02 should stay unchanged if membership and field contracts stay constant. Restore metadata afterward. Change a span only; R05 should change, R09 should remain stable.
4. Run actual target dependency build and framework session tests after reviewed target contracts and held backend dependencies are ready. No preview Apply; no SQL execution or target edits by generator.
