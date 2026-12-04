# CONTACT-V1 B03 — actual runtime acceptance checkpoint

4 December 2026. B03 is partially executed; live database acceptance remains blocked. This report supersedes earlier statements that no .NET SDK or native generation was available. No new ZIP, production Apply, metadata contract, module-specific generator dispatch, or HOLD feature implementation was introduced.

## Authoritative baseline

The exact Library files `/SmartOfficeFromUI/SmartOffice_CodeGenerator_Contact_V1_B02_20261204.zip` and `/SmartOfficeFromUI/SmartOffice_New_Chat_Continuation_Prompt_Contact_V1_20261204.md` were retrieved. The entire continuation guide, root release notes and Contact checkpoint were read. No older archive or patch was restored.

Archive: 24,930,051 bytes, SHA-256 `2286731bba64de5ca625bd5f0bd96c2218190f9a644b85066ddcc075452391b9`, 7,363 unique safe relative file paths, CRC pass. Exact inventory and all 7,362 manifest hashes match. Generator: 7,360 files; embedded GR03 reference: 1,861 files; candidate templates: 23/23 match. The input archive remains immutable. Original archive MANIFEST.json describes the input, not this updated checkpoint.

Cumulative source: `/workspace/scratch/ca4e3ca41ca6/work/SmartOffice-CodeGenerator`.
Evidence root: `/workspace/scratch/ca4e3ca41ca6/acceptance`.
Disposable fixture target: `acceptance/target`; separate Country/State semantic targets: `acceptance/target-countries` and `acceptance/target-states`.

## Gate results

| Gate | Result | Actual evidence and remaining boundary |
|---|---|---|
| R01 | PASS after correction | Actual .NET 8.0.408 SDK, Node v24.22.3, npm 11.19.1, Python 3.12.16. NuGet/npm restores succeeded. Generator .NET and React production builds passed. |
| R02 | BLOCKED for complete trio acceptance; Contact native PASS | Native Scriban produced all 23 Contact artifacts: 14 React and 9 backend, eight shared candidates and SQL01. Native generic/presentation/transaction fixtures and two declared-section fixtures passed. Country/State generation and semantic builds passed. Department protection correctly blocks retained RowVersion absent from registered metadata; HOLD preserved. |
| R03 | BLOCKED | Browser performed Test Configuration and Save & Continue for the exact disposable AR02 target. Actual HTTP draft schema validation returned 200. Actual Final Save, page listing and schema-compatibility calls returned 500 because `ConnectionStrings:DefaultConnection` is empty. No SQL transaction, saved revision, assigned design identities or database readback exists. |
| R04 | BLOCKED for Contact live Apply/CRUD | Fixture-generated Contact target .NET and React semantic builds passed. Actual target API health returned 200; unauthenticated Contact GET/POST/PATCH returned 401. Actual Chromium opened Designer and target login without JavaScript exceptions. Live login, committed-metadata generation/preview, reviewed Contact Apply, Contact-specific rollback, GridId List/CRUD and SQL audit stamping are unexecuted. |
| R05 | BLOCKED for final acceptance/freeze; recovery checkpoint available | All 23 canonical template hashes remain unchanged. Final offline Contact preflight passed. Source fixes and native evidence are recoverable through the B03 patch/manifest/evidence checkpoint. Final freeze is not declared while live gates and Department compatibility remain open. |

## Consolidated source corrections

1. `Server/CodeGeneration/TokenBuilders/BackendInputTokenBuilder.cs`: the first actual .NET build failed with CS0136. The string-array branch declared `options` in a scope conflicting with a later pattern variable. Rename that local to `arrayOptions`; generated expressions are unchanged. Rebuild passed.
2. `tests/CodeGenerator.Rebuild.Phase01/SharedRegistrationChecks.cs`: the older fixture expected the module structure audit to be missing. GR03 contains it. Test exact preservation when present and independently remove/restore it inside the disposable fixture to prove missing tooling is still reported without inventing a replacement. The complete native fixture suite then passed. No production guard was weakened.
3. `vite.config.ts`: actual dev startup scanned embedded target HTML/projects and copied .NET output, reporting unrelated missing packages. Restrict optimizeDeps discovery to the Designer `index.html`. Actual dev startup and browser loading then succeeded; React production build passed again.

No canonical template, embedded reference, physical setup SQL, AuditRole contract, business runtime framework, auth policy or export permission was modified.

## Fresh native and semantic results

- `--fixture`: actual Scriban rendering, C# validation, staging, rejection cases, shared registration composition, explicit ROV and temporal persisted presentation, option/temporal contracts, original-byte backups, interrupted replacement rollback, journal state and reverse operations passed for the generic fixtures. These filesystem transaction tests are not Contact Apply acceptance.
- `--declared-section-fixture`: Shipment and Enrollment passed direct/discriminator owner contexts, declared dependencies, owner display and Create/Edit unavailable related sections.
- `--contact-v1`: all six editable controls and layout order, four independent audit roles, invalid/duplicate/conflicting role metadata, date-only conversion, phone boundary, email annotation, server-owned INSERT/UPDATE SQL, unchanged creation roles, initially NULL modification roles, AuthSession actor expressions, UTC Z projection, request exclusion and renamed audit-column support passed in native generated output.
- `--standard-crud-trio`: all 69 canonical artifacts rendered. Final registration gate failed because Department's retained DTO/parser requires RowVersion while its registered metadata excludes it. The output verifier also stopped at that same conflict; neither is labelled passed. No RowVersion registration or activation was added.
- Country and State were each materialized from their reviewed native fixture candidates into separate disposable reference copies. Both full React and .NET builds passed, including retained parser compatibility candidates. Their native fixture checks confirmed no implicit audit actor dependency.
- Contact's 32 candidates were reviewed and materialized only as a fixture overlay for semantic compilation. This direct test materialization is not the supported Generate/Preview/Apply workflow and is not represented as such. Contact full React and .NET builds passed with no .NET warnings/errors.
- The target's mandatory `node scripts/check-module-structure.mjs` passed the Contact-specific direct GridId List, page hook, Detail shell/form and BS controls checks, then exited 1 at its fixed whole-project inventory assertion: 16 primary modules versus the original 15. Shared S23 currently preserves this authored audit script and explicitly requires new-module coverage review. The aggregate audit is not labelled passed; the fixed count was not weakened or silently changed in the embedded reference. This tooling/inventory integration review remains open before final Apply acceptance.
- A separate compiled-target probe executed 23 checks against the actual generated assembly: trim/default handling, required fields, email, length, date-only calendar validity, phone grouping, nullable/non-null inputs, sparse patch, rejection of client PK/audit/RowVersion fields, and reviewed AuthSession principal parsing. No SQL was used. The initial probe incorrectly expected phone grouping to be stripped; it was corrected to the existing PhoneNumberText contract, which preserves grouping. No phone production code changed.

## Actual HTTP/browser boundary

| Request | Actual status |
|---|---:|
| Generator GET `/api/designer/schema-compatibility` | 500: missing connection configuration |
| Generator GET `/api/designer/pages` | 500: missing connection configuration |
| Generator POST `/api/designer/validate` with Contact draft | 200 |
| Generator POST `/api/designer/final-save` with Contact draft | 500: missing connection configuration |
| Generated target GET `/api/health` | 200 |
| Generated target GET `/api/contacts/1` without session | 401 |
| Generated target POST `/api/contacts` without session | 401 |
| Generated target PATCH `/api/contacts/1` without session | 401 |

The real browser completed local target validation/selection and reached `#/app-tables`; metadata loading showed the actual connection error. The target browser reached `/login`. No authentication bypass, API response mock or fabricated committed page/revision was used. Page JavaScript exception lists were empty. A successful error/login screen mount is not Contact visual/CRUD acceptance.

The system Chromium launcher pointed to a missing binary. Playwright's dependency installation could not elevate (`su: System error`), and its browser CDN returned Site Unavailable. A separate bundled Chromium runtime installed through npm provided an actual headless browser for the successful run. This tooling lives outside the generator dependencies and source.

## Reviews and exact unresolved prerequisites

- No isolated SQL connection, SQL Server service or credentials are supplied. The generator connection is blank; no database-related environment connection was present. Docker/Podman are absent and the host is Debian 13, outside Microsoft's documented native SQL Server distribution list. An unsupported host/database substitute was not introduced. The owner was asked for an isolated development connection or a supported local setup choice; no reply was available at checkpoint time.
- The Contact setup SQL was reviewed, including the explicit database guard, metadata prerequisite, Users foreign keys, collision checks, application metadata lock, transaction and all four AuditRole rows. It was not executed or edited to disable its guard. Candidate TableId 8900 / ColumnIds 89001–89011 and fixture PageId 2900 / GridId 1099 are not proof of live availability or Final Save allocation.
- Shared registrations preserve DI/MVC and reviewed actor context, existing module audits and paired GridId catalogs. Actual target fallback authentication denies anonymous requests. Composer warnings remain for approved EN/HI `Contact` label values, explicit export policy and OpenAPI mapping. The existing export catalog does not include the Contact candidate GridId; no export permission was inferred or granted. These reviews do not establish successful authenticated export.
- Department compatibility remains blocked by retained RowVersion. Preserve the HOLD and existing authored Department; do not bypass the conflict or label trio acceptance passed.
- To finish R03/R04, supply a reachable reviewed isolated SQL development connection with sufficient setup rights, then run reviewed prerequisite/setup SQL, actual Designer Final Save/reopen, committed-metadata Preview, reviewed test Apply/backup/rollback and authenticated Contact browser/SQL audit checks. Use real assigned IDs and the existing workflow. Resolve required locale review through approved values. No new metadata contract is required by the corrections in this checkpoint.

## Commands and evidence

From the generator root, with DOTNET pointing to `/workspace/scratch/ca4e3ca41ca6/runtime/dotnet/dotnet`:

```sh
npm ci --no-audit --no-fund
"$DOTNET" build Server/CodeGenerator.Api.csproj
npm run build
python3 scripts/test-contact-v1-preflight.py
"$DOTNET" run --project tests/CodeGenerator.Rebuild.Phase01 -- --fixture "$PWD/Server"
"$DOTNET" run --no-build --project tests/CodeGenerator.Rebuild.Phase01 -- --declared-section-fixture "$PWD/Server"
"$DOTNET" run --no-build --project tests/CodeGenerator.Rebuild.Phase01 -- --contact-v1 "$PWD/Server" "$TARGET" "$CONTACT_STAGE"
"$DOTNET" run --no-build --project tests/CodeGenerator.Rebuild.Phase01 -- --standard-crud-trio "$PWD/Server" "$TARGET" "$TRIO_STAGE"
node scripts/verify-standard-crud-pair-output.cjs --native "$TRIO_STAGE" "$TARGET" --include-state
```

The last two trio commands failed at the documented Department registration guard. Contact and trio stages were distinct fresh directories outside generator and target. Semantic target builds used `dotnet build server/ptsOffice.Api/ptsOffice.Api.csproj` and `npm --prefix client run build` in their respective disposable roots. Additional probe and browser source, successful/failing logs, actual HTTP results and exact Contact candidate contents/hashes are retained in the companion B03 evidence JSON.

Recovery: start only from the exact B02 cumulative ZIP/hash above; apply the B03 checkpoint patch once from `SmartOffice-CodeGenerator`, then verify every path in the B03 source manifest. Do not apply historical State/BSYNC/Contact B01/B02 patches. No build output, node_modules, bin/obj or local registrations belong to the source checkpoint. City V1, Contact V2, RowVersion concurrency, Relationship Designer and legacy cleanup remain ON HOLD.
