# Phase 03 partial verification

- 17 catalog paths and token keys verified statically; all 17 Department paths exist in embedded AC01. B05/B07 absent from fresh catalog and template directory.
- Two synthetic module manual-token probes: GridId/search column IDs, non-Id primary key, title escaping, route/query naming, i18n braces; 24 TS/TSX syntax probes passed. These are not native C#/Scriban output or full React type checking. Previous 11-template strict TS probe with test dependencies passed.
- Existing compiled preview tree/diff, 17-file folder tree, SQL column properties, metadata, validation, column properties and line-diff tests passed. Static app-only SQL target audit passed.
- Native fixture updated for 17 outputs and 16 new files in comparator fixture. B01 gets syntax checks only until B09 and host dependencies are present; prior C# contract semantic probe excludes B01. Not executed because .NET SDK unavailable. No live SQL or browser test, no actual generated-content comparison, no target writes/deletions or SQL execution.
- R07 depends on R05/R09. B01 depends on B09 and held B05/B07; preview only. Page title/name used as label/fallback localization key; future registration review required. GridId directly from committed metadata; shared grid registration review remains later scope.
- Command output: phase03-checks.txt. No new ZIP. Continue cumulative working project. Backup original modified files with relative hierarchy under phase02_before_phase03 checkpoint.
