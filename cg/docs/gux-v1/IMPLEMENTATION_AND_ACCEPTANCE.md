# GUX-V1 — Generation Workspace UX Simplification

Baseline: DNE-V1 final ZIP plus the verified Codex DNE merge checkpoint. The approved compact CDS-V1 design tokens, shared TreeView and docking behavior remain intact. No new metadata contract, dependency, SQL migration, backend implementation or Real Project source change.

## Implemented scope / final review

| Batch | Result |
|---|---|
| GUX-01 | Audited actual FreshWorkspaceLifecycle diagnostics, registration decisions, preview/approval state and shared file review controls. |
| GUX-02 | Short title, single toolbar, visible target identity/path, project action disclosure, nonzero status counts. |
| GUX-03 | Compact search and icon-based filter/expand/collapse. Unchanged files hidden by default; available in filter. |
| GUX-04 | File-specific source modes, approval inclusion, contextual resolution/merge panel, file action menu (copy/download/path/ownership). |
| GUX-05 | Reusable ReviewSummary, ReviewIssues and ReviewDetails presentation components. |
| GUX-06 | Structured error/warning and file/dependency/registration issues, deduplication of matching registration diagnostics, Go to file; unclassified metadata notes retained verbatim. |
| GUX-07 | Fixed footer with selection disclosure, Review Changes, Apply Selected and Close. History/recovery accessible from project menu; explicit recovery action when readiness requires it or an error is shown. |
| GUX-08 | Reuse ReviewDockWorkspace and pin/auto-hide/resize; new GUX preference namespace to begin with collapsed bottom dock. Blocking issues open Issues automatically; user's later docking changes persist. |
| GUX-09 | Actual component rendering in Chromium in both themes: 13px font, 23px tree rows, 81.6% modal height for review document in tested default viewport (1600x1000). |
| GUX-10 | Focused regression checks, API/approval source checks, integrity comparison and packaging. Native integrated acceptance remains open. |

## Safety

`selectionReady`, `applyFreshPreview`, explicit resolutions, manual merge validation, coherent dependency selection, transaction ID replay and confirmation flow remain unchanged. No automatic approval or write. SQL01 remains optional and never executed. Error/warning severity is based on structured data from the backend. Registration entries already represented by an exact matching diagnostic are not duplicated in Issues. Unmatched registration states are warnings/action items, not independently invented authorization blockers. All technical details and original diagnostics remain accessible. No changes to backend, BaseProject or database scripts.

## Verification

25 focused scripts passed: 22 code/source/TypeScript tests and three actual React/Chromium suites. All 149 frontend TS/TSX files passed syntax parsing. Targeted strict type check uses typed external dependency doubles. Browser tests load the production React components via an existing local React bundle and mock API; no target files were written. The GUX screenshots use actual AR03 source text with controlled proposed differences, not live generated SQL/metadata. 18 screenshots (9 states x 2 themes) are provided in the separate evidence ZIP. Logs are in GUX_HANDOFF/test-logs/ at package root.

An older shared-registration test expected obsolete AR02 diagnostic wording; the assertions were updated to the exact unchanged BaseProject messages and re-run successfully. One unrelated historical BSYNC migration test requires its old target reference ZIP, which was not supplied; not passed. Full npm dependency restoration attempted offline: ENOTCACHED. Native .NET and real SQL / target Apply not executed. No native compilation certification. Existing backend does not expose per-stage progress for this Generate dialog; busy state is honest and no simulated progress percentages are shown. Previous native/Windows BPO acceptance items remain open. New GUX dock preference namespace starts with default layout rather than importing old pin/width settings.

## Local acceptance

Stop previous generator processes, back up local source/configuration, extract to a new location (or replace your generator source after backup). Restore your local SQL connection configuration. Open Server/CodeGenerator.Api.csproj in Visual Studio; rebuild/run. In generator root run `npm ci`, `npm run build`, then `npm run dev`. Re-select existing target E:\testcg; do not reinitialize it and do not rerun SQL migrations for GUX. Open http://localhost:5173/#/designer and Generate Project for Departments. Verify default collapsed review center, file actions, explicit review, unchanged filter, light/dark theme and apply readiness. Only Apply to an approved target after review.
