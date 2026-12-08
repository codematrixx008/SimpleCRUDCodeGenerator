# Phase 06 — Local testing guide

## 1. Run safely (default Preview only)
1. Extract this complete project in a separate Code Generator directory. Retain the supplied immutable AR02 reference at Server/Templates/SmartOffice/Reference/HRMS-AR02/files.
2. Copy the exact AR02 files to a disposable external target, e.g. `D:\CG-Test\SmartOffice-AR02-Phase06`, not your actual Git working repository and not inside the generator directory. Existing Project mode must recognize AR02. Do not change the embedded Base.
3. Use isolated development SQL with the required Designer metadata schema/extensions and approved AppColumns SQL property migration `database/61_AppColumns_Sql_Properties.sql` if missing. Final Save owns committed metadata. Never execute SQL automatically. Configure the existing connection through environment/user secrets.
4. Install .NET 8 SDK and npm dependencies (`npm ci` in generator root). Run `dotnet build Server/CodeGenerator.Api.csproj`, `dotnet run --project tests/CodeGenerator.Rebuild.Phase01 -- --fixture Server`, and the focused checks listed in `phase06-checks.txt`. Any native failure blocks activation. Run `npm run build` and verify the generated target's own React/.NET semantic builds and representative isolated SQL/API/browser flows before attempting test Apply. The current archive has not passed those gates here.
5. Run existing Start-CodeGenerator.cmd. Select the disposable target in Local Development Setup (Existing), then open a committed standard Department page or a new isolated pilot page with explicit Parent/List/Detail tabs and complete metadata. File → Generate Project → Generate / Refresh. The selected target is compared, not the embedded Base. Review diagnostics; incomplete metadata or source/registration conflicts are blockers. No real project writes in default configuration.

## 2. Review changes
- Open the left folder tree and view original/generated source. Select actionable files. `Select coherent module changes` selects all required non-SQL changes. For Untracked/Conflict/DeletedExternally choose explicit acceptance only after code review; for Merge choose reviewed merged source or explicit generated replacement. Manual merged content can be submitted for individual text files; shared and SQL changes are exact candidates only. Default selection is empty. Equal BaseCopy/unowned files are not adopted. Optional SQL01 can be selected independently of the coherent file group but global readiness blockers still apply.
- Change a committed control placement temporarily, Final Save, Generate again and inspect R04/R05/R09 and SQL01 as applicable. Change a Grid column width and verify SQL01; change a target file with a temporary comment to observe Untracked or tracked preservation/conflict. Restore metadata and temporary file changes after testing. SQL01 is a review script, never executed by Apply/Rollback.

## 3. Test activation only AFTER acceptance
The shipped settings `Workspaces:EnableFreshTestApply=false`, `Workspaces:FreshApplyTestRoot=""` intentionally prevent Apply. There is no production enablement. After successful native generation/build/isolated SQL/API/browser checks and explicit operator review, the local developer can opt into **one disposable exact root** for test activation. Example PowerShell environment (start backend from same environment):

```powershell
$env:Workspaces__EnableFreshTestApply = 'true'
$env:Workspaces__FreshApplyTestRoot = 'D:\CG-Test\SmartOffice-AR02-Phase06'
```

Existing development/loopback/origin/filesystem/local-setup approval rules remain enforced. The configured root is an operator assertion, not a proof the root is disposable. Do not set it to a production project. Generate fresh after configuration/restart; unresolved errors still disable Apply. Review all required files, click Apply Selected and approve the confirmation. Apply sends IDs/fingerprint and transaction ID only, not paths/file bytes. The server revalidates metadata/current/host/state and backs up before writing. Check receipt and compile on the trusted development host. No automatic build or database execution. Turn off by removing these two environment variables and restarting.

## 4. History, rollback and recovery
History displays FreshAR02 transactions. Review complete rollback; the server checks current file/state hashes. Restore only if conflict-free. It restores original bytes, including project/manifest state, and removes only newly created transaction files. Later operations or developer changes can block rollback; reverse later operations first or review manually. Partial rollback is not enabled for fresh scope. Recovery can be explicitly requested after interrupted Apply and stops on unexpected edits. Backups: `.codegen/history/<transaction>/before/<relative path>` and `after/<relative path>`, with journal; snapshots and ownership in `.codegen`. Do not delete history or snapshots while needed. File rollback does not undo Designer Final Save or any manually executed SQL.

## 5. Staging and blockers
Generator Server/GeneratedOutput contains review staging only; approval is server cached for 20 minutes, superseded by new Generate for same workspace/page. At 128 runs, archive reviewed staging runs outside generator (never delete .codegen history or target files). SDK, live DB and target/browser acceptance are unresolved in this delivery. See verification matrix and deferred register. Phase 07 cleanup is not started.
