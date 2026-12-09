> **FLP-V1 supersedes earlier layout CSS policies.** Start with `READ_FLP_FIRST.md` and `SmartOffice-CodeGenerator/docs/FRAMEWORK_LAYOUT_GENERATION_CONTRACT.md`. The prior notes below are historical where they conflict (including GLC generated CSS examples). No new FLP SQL migration. Native acceptance pending.

> **Latest native checkpoint — 8 December 2026:** read `RCS_NATIVE_HANDOFF/REPORT.md`. Designer registration/Final Save/reopen/reuse and generated Addresses component CRUD passed; additional Detail SectionList generation defect fixed. Full Employee1 host generation/publication remains blocked by documented metadata/dependency diagnostics. This is a Testing Candidate.

> Latest update: DLS-V1 — read `READ_DLS_FIRST.md` and `DLS_HANDOFF/IMPLEMENTATION_STATUS.md` before the historical instructions below.

# Latest WDS-V1 update — 2026-12-08

Read `READ_WDS_FIRST.md` and `WDS_HANDOFF/IMPLEMENTATION_STATUS.md` first. Automatic package-relative storage defaults supersede the older manual path setup below. GOW-CLOSURE historical evidence and remaining acceptance in `GOW_CLOSURE_HANDOFF/OFFLINE_FOLLOWUP.md` remain applicable to the previous checkpoint. Native acceptance of WDS is pending.

---

# Current checkpoint: GOW-V1 Batch 4 (GOW-09 testing candidate)

Read `GOW_HANDOFF/IMPLEMENTATION_STATUS.md`, `ACCEPTANCE_MATRIX.md` and `APPROVED_BLUEPRINT.md` first. GOW-09 cumulative testing candidate: Batch 1–4 source changes retained. Output review, validated manual merge, exact-owned section rename/retirement, selected-file path/containing-folder action and both themes integrated. Eight controlled Chromium suites (including synthetic scale) and seven additional suites passed; Department controlled A/B replay passed. NOT full acceptance: independent publication groups require aggregate-descriptor recomposition; broader module retirement remains review-blocked; native compile, SQL/render, actual output transactions/ZIP/Windows launch and native performance remain open. See current matrix. No intermediate ZIP in Batches 2–4.

For Generation Only, choose a separate empty output directory or Managed. Managed requires an existing server-owned absolute directory configured as `Workspaces:GenerationOnlyManagedRoot`. No BootstrapSource copy or configuration required for GOW. For New/Existing Real Project, retain the previous BootstrapSource setup where required. Optional local Windows actions require `Workspaces:EnableOutputWindowsActions=true` and a local Windows host; VS Code requires an explicit `Workspaces:OutputVSCodeExecutable` absolute executable path. Do not use output folder as a Real Project root. Read the historical instructions below only for their respective modes.

---

# Run BPE-V1 candidate

Use Visual Studio, VS Code, SSMS; .NET 8 SDK, Node/npm, SQL Server 2019+ (compatibility >=150). Open `SmartOffice-CodeGenerator/Server/CodeGenerator.Api.csproj`, configure `ConnectionStrings:DefaultConnection` locally, use the Development http profile and existing approved local workspace settings; start API. At CG root run `npm ci`, `npm run dev`. Keep existing safety settings and approved roots. For Existing mode select your actual external project directory; no bootstrap setting or pack needed. For a NEW empty test SQL database use the actual linked reference's `database/Utilities/Combined_Setup.sql` or verified external AR03 pack, then applicable CG scripts 58–61 as reviewed in DPA guide; do not reinitialize existing DB blindly.

## New Project only
Extract `SmartOffice_BootstrapSource_AR03_20261207.zip` separately, e.g. `E:\SmartOffice\BootstrapSource`. Set server-local `Workspaces:BootstrapSourceRoot` to that absolute extracted directory in `Server/appsettings.Development.json` (JSON backslashes must be escaped) or environment variable `Workspaces__BootstrapSourceRoot`. Restart/refresh if necessary. Do not configure it to the generator or a registered target. New Project plan/start/download/recovery verify the pinned manifest. Preserve the exact pack until pending bootstrap operations complete. Existing mode requires no pack. A missing or changed pack blocks New bootstrap, not unrelated Existing generation.

## Native acceptance to run from CG root
- `dotnet build Server/CodeGenerator.Api.csproj` and publish to a clean disposable output; confirm no BaseProject copies.
- `dotnet run --project tests/CodeGenerator.Generation.Tests -- . --bpe-independent` with neither external test variable configured.
- `dotnet run --project tests/CodeGenerator.Rebuild.Phase01 -- --fixture-independent Server` (independent subset; no parity claim).
- Set `SMARTOFFICE_REFERENCE_ROOT` to the actual Real Project for parity and linked target contract tests; run `dotnet run --project tests/CodeGenerator.Generation.Tests -- . --bpe-target-contract`.
- Set `SMARTOFFICE_BOOTSTRAP_ROOT` to the verified external pack for native `--bpo-copy-core` and `--base-project-line-endings` Generation.Tests commands.
- `npm run build`; actual browser and live SQL. On a disposable copy of the Real Project run Department/DRD focused generation, compare, reviewed Apply, rollback with no bundled pack. Validate changed non-contract CSS accepted, missing required contracts fail closed, target dependency changed after preview rejected. Verify new project bootstrap with external pack, absent pack, changed source, recovery and Windows paths per blueprint.

Do not modify the user's original Real Project during acceptance. Prior DPA metadata SQL is reviewed/explicit only; existing specialized gates remain. Full independent native acceptance not run in the implementation environment.
