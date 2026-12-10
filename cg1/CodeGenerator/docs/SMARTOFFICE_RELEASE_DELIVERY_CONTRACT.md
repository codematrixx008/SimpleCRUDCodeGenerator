# SmartOffice — Mandatory ZIP Delivery & Local Installation Contract

**Status:** Owner-mandated, permanent. Effective 2026-12-09.

**Scope:** Every updated SmartOffice Code Generator cumulative ZIP, its release documentation, local installation instructions and Library handoff. This contract supplements the existing locked architecture and development rules; it does not waive native acceptance gates or authorize changes to the original Real Project, protected BootstrapSource, or the owner's existing database. Apply it to partial checkpoints too, with explicit incomplete status and safe testing limitations. Never label an incomplete checkpoint a final release.

## 1. Owner's local development environment

- OS: Windows; Visual Studio for .NET backend; SQL Server Management Studio (SSMS); Node.js/npm for React; PowerShell.
- Git repository: `D:\GitProjects\SimpleCRUDCodeGenerator`.
- Current working installation (as of 2026-12-09): `D:\GitProjects\SimpleCRUDCodeGenerator\cg04`.
- Default initial testing: Generation Only project mode, Managed output storage, a new release-specific workspace name for each major release.
- Preserve the working installation and all existing workspace outputs. Recommend the next available numbered sibling installation (e.g., `cg05`) for a new major release unless replacement is explicitly justified and safe. Do not assume a suggested folder is empty; instruct the owner to use a different unused sibling if occupied.

## 2. Clean complete cumulative ZIP

Deliver all runnable source, required runtime assets and database setup/migration scripts, not a diff-only archive. Keep the extracted root minimal and self-contained. Expected essential root structure:

```text
<installation>/
  SmartOffice-CodeGenerator/
    AGENTS.md
    docs/
      SMARTOFFICE_RELEASE_DELIVERY_CONTRACT.md
      [locked architecture documents]
    database/
      [verified setup and migration scripts]
    Server/
    [frontend and remaining required source]
  BootstrapSource/
  Configure-Bootstrap.ps1
  START_HERE.md
  RUN_GUIDE.md
  MANIFEST.json
  PACKAGE_MANIFEST.json
  [one consolidated release documentation/handoff directory]/
    FRESH_DATABASE_SETUP.md
    EXISTING_DATABASE_UPGRADE.md
    RELEASE_CHANGES.md
    TESTING_GUIDE.md
    KNOWN_ISSUES.md
    CONTINUATION_GUIDE.md
    [historical reports, implementation documents, testing evidence and handoff records]
```

The precise layout must be verified against actual runtime paths and the manifest contract; any necessary additional root files must be explained. Consolidate historical handoffs under a single directory rather than accumulating root-level folders for each development phase. Keep locked architecture documents in working source. Preserve all required dependencies and protected BootstrapSource contents; never remove runtime assets merely because a filename appears historical. Exclude node_modules, bin, obj, machine-specific WorkspaceState/Workspaces, temporary/build artifacts, local credentials, local secrets/configuration overrides, and unnecessary duplicate source snapshots. Do not export proprietary local settings or accidentally delete required dependency lockfiles.

## 3. Exact extraction and installation instructions

For every new ZIP, state explicitly whether to replace an installation or extract to a fresh sibling (normally `D:\GitProjects\SimpleCRUDCodeGenerator\cg05` for the next release, if unused). State the exact recommended path for that release. List required runnable directories/files, documentation-only directories/files that may safely be archived, old folders that must be preserved, files that must not be carried forward, and exactly which obsolete paths may be removed. Show the expected final folder tree after cleanup. Do not ask the owner to identify clutter manually. Do not delete or overwrite the existing installation, database, workspace or outputs automatically. Verify instructions against actual package content, references and paths.

## 4. Database setup: two distinct scenarios

### A — Upgrade existing database

State whether SQL changes are required. If none, explicitly say no SQL script needs to be executed. Otherwise provide exact relative paths/filenames, execution order, required values/parameters, database target, prerequisites, idempotence, expected impact on existing data and saved designs, backup/rollback precautions, and read-only verification SQL with expected results. If an operation is not safe for a production/working database, state that clearly and use a disposable test copy. Do not automatically modify or delete the existing database.

### B — Completely fresh database

Provide the full verified order from an empty SQL database through BaseProject setup and all required Code Generator migrations to a runnable Designer application. Prefer a single consolidated verified Code Generator setup script rather than numerous historical patches, while retaining required upgrade scripts. Independently check required metadata tables, columns, stored procedures, layout extensions, dependencies and ordering against actual source and SQL; do not assume `Combined_Setup.sql` alone suffices. State required parameters, rerun/idempotence behavior, verification queries and expected results. Report whether SQL has actually been executed; static SQL inspection is not native execution. Include any mandatory owner-reviewed mapping/backfill steps and explain if the fresh path cannot yet be verified.

## 5. Backend configuration

Inspect the actual delivered source before writing configuration guidance. Give exact relative and recommended absolute file paths. Explain separately SQL connection strings, `appsettings.json`, `appsettings.Development.json`, workspace settings, automatic path resolution and required feature flags. Give complete syntactically valid JSON examples for the applicable configuration or clearly scoped replacement objects with merge instructions that preserve unrelated settings; never embed real credentials. Preserve portable WDS-V1 defaults. Do not require manual entry of `BootstrapSourceRoot`, `GenerationOnlyManagedRoot`, `ApprovedRoots` or `RegistrationDirectory` where automatic defaults support them. Inspect environment overrides, development launch settings and any configuration precedence that affects installation. Distinguish required settings from optional overrides and explain deviations.

## 6. Backend startup

Verify actual .NET project/solution path, SDK version, launch profile, build/run commands, configured backend port, Swagger availability/URL, actual API endpoints for database/schema verification and expected successful responses against delivered source. Give exact Visual Studio startup steps. Do not assume ports or endpoint names from earlier releases. If no native build was executed, state that instead of implying the app builds successfully.

## 7. Frontend startup

Give exact PowerShell commands using the recommended extraction location; include dependency installation (use the actual package manager/lockfile), production build verification and development startup. Verify frontend URL, API configuration/proxy, and required Node/npm compatibility against actual source. Explain avoiding port conflicts with previous installations, stopping old processes safely, and isolating stale browser drafts without erasing unsaved designs. Do not require copying old node_modules or machine-specific state. Report actual build status separately from instructions.

## 8. Fresh workspace setup

Default: Generation Only, Managed storage, new release-specific workspace name. State whether existing Workspaces and WorkspaceState can be reused, whether a fresh workspace is mandatory or recommended, and how to preserve existing outputs/drafts safely. Give exact Local Development Setup values, Test Configuration workflow and expected successful results, Save & Continue steps, and how to open Designer. Preserve WDS automatic paths; don't force a fresh database merely because a fresh workspace is needed. Do not represent an incomplete or disabled workspace/generation capability as available.

## 9. Focused release-specific testing

Cover newly implemented functionality and directly related regression scenarios only. Provide exact expected generated filenames, file counts, relevant UI steps and expected results, with references to actual source/template inventory; distinguish proposed counts from verified actual generated outputs.

For MPM-V1, cover: Department, Department2 and Department3 Pages using the same primary table; distinct PageIDs/GridIDs/TabIDs/routes and different field selections; independent Detail Forms; Final Save and reopen; shared compatible module recognition; generation without duplicate identity conflicts; shared backend/frontend data files and separate Page-specific files; partial-update safety (omission vs explicit null, validation and authorization); Compare Workspace; export and publication. Also verify the approved DGL-V1 8-column Designer policy (ColSpan 2, 4, 6, 8; no arbitrary saved-layout migration) and FLP-V1 framework-based TSX layout generation. Preserve MPM ownership, safe retirement and rollback gates. Explicitly mark blocked or unavailable test cases as such; do not direct the owner to test an unfinished feature as if ready.

## 10. Testing transparency and acceptance

Report each category independently: source implementation completed/partial/pending; offline checks; native .NET compilation; native SQL execution; browser testing; actual generated application testing; pending tests and genuine blockers. Never claim an unexecuted test passed or equate syntax checks with a native build. When the native runtime is unavailable, make at least two genuine setup attempts and document the commands/steps, outcomes, and actual blockers. Preserve existing mandatory acceptance gates; source-only checkpoints are not native-accepted final releases. Document any unresolved verification, architectural deviation, or decision made without owner guidance.

## 11. Mandatory delivery documents and release integrity

Every final ZIP must include `START_HERE.md`, `RUN_GUIDE.md`, `FRESH_DATABASE_SETUP.md`, `EXISTING_DATABASE_UPGRADE.md`, `RELEASE_CHANGES.md`, `TESTING_GUIDE.md`, `KNOWN_ISSUES.md`, `CONTINUATION_GUIDE.md`, locked architecture documents and source/package integrity manifests. Keep all synchronized with the actual shipped source, SQL scripts, startup settings and evidence. Put the two starting guides at the root, and link to the other release documents in the consolidated handoff directory. Maintain this permanent contract within working source and reference it from `AGENTS.md`.

Before delivery, verify ZIP CRC, independently calculate the archive SHA-256, validate every source and package manifest hash, verify coverage and duplicate-entry absence, and check protected-source integrity. Generate manifests after all content changes, honoring the existing manifest self-exclusion conventions; keep the external archive hash in the integrity report rather than creating a circular self-hash. Upload the complete cumulative ZIP and important development documents to the owner's ChatGPT Library and verify upload success. Report the actual Library location. Do not claim upload or integrity success without evidence.

## 12. Mandatory final response order when delivering a ZIP

1. Download link for the complete updated ZIP (with actual release/checkpoint status).
2. Implementation summary.
3. Pending issues and limitations.
4. Exact extraction location.
5. Required folder structure, including preservation, cleanup and documentation-only items.
6. Database setup or upgrade instructions (separate scenarios A/B).
7. Backend configuration.
8. Backend startup.
9. Frontend startup.
10. Fresh workspace setup.
11. Release-specific testing instructions.

Include actual integrity verification and Library upload results without disrupting the required sequence. The instructions must enable the owner to go from extraction to a runnable Designer without additional basic installation questions, subject to clearly disclosed genuine blockers. Approval of this delivery contract does not imply approval of unrelated architecture changes.

## Release checklist (developer use)

- [ ] Confirm authoritative baseline and protected source hashes; identify actual release scope.
- [ ] Inspect source/SQL/configuration and derive setup and test instructions from the package.
- [ ] Verify upgrade and fresh database prerequisites, report actual execution status.
- [ ] Verify clean packaging, required runtime assets, documentation links and exclusion rules.
- [ ] Run available offline/native gates; log genuine setup attempts and pending tests.
- [ ] Synchronize all mandatory documents, update manifests and independently verify archive.
- [ ] Upload ZIP and key documents to Library; provide exact extraction and startup instructions in prescribed order.
