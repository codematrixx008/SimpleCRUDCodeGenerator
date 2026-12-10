# SmartOffice Code Generator V2 — Phase 04 Generated Source Explorer
Cumulative Phase01 Metadata + Phase02 Designer + approved CG01–CG12 Standard CRUD source generation + GE01–GE10 Generated Source Explorer. Source candidate; native acceptance pending. V1 is immutable. No target project modification, bootstrap, comparison, Apply, export or specialized related generation.

Extract into NEW `D:\GitProjects\SimpleCRUDCodeGenerator\cg-v2-04`. Preserve V1 and Phase01/02/03. Read [RUN_GUIDE.md](RUN_GUIDE.md), [fresh SQL](ReleaseDocs/FRESH_DATABASE_SETUP.md), [existing DB](ReleaseDocs/EXISTING_DATABASE_UPGRADE.md), [testing](ReleaseDocs/TESTING_GUIDE.md), [known issues](ReleaseDocs/KNOWN_ISSUES.md), [changes](ReleaseDocs/RELEASE_CHANGES.md).

## Quick start
1. SQL Server, SSMS, .NET 8 SDK, Node/npm. No Phase04 SQL upgrade; reuse compatible Phase02 DB or execute documented fresh sequence.
2. Configure Server/appsettings.Development.json; `dotnet restore`, `dotnet build`, `dotnet run --launch-profile http` in Server.
3. Project root: `npm ci`, `npm run build`, `npm run dev`; React http://localhost:5174, API http://localhost:5002/swagger.
4. Designer: select a saved Main Page, Final Save, File > Generate Project… > Generate. Inspect the generated folder tree and select actual source files in the same popup. No target app integration.
5. Run local native fixture and acceptance described in testing guide. This delivery has not executed actual generation, native build or live SQL/browser testing in the available environment.

## Phase04 generated source explorer
- File > Generate Project opens the wide popup. The current selected saved Page's latest completed run (initiated for that PageID) is recovered from its manifest, even after closing/restarting. If the revision differs, the UI labels it previous saved revision. No automatic generation or SQL write.
- Generate remains the only footer action. Successful generation replaces the displayed run, auto-loads the file tree, and opens a source file. Failed generation leaves the prior run visible. Refresh reloads the current run/tree (or retries latest when no run exists).
- Expand/collapse/search the left tree; resize with the splitter, maximize/restore the window. Select files to open read-only tabs. Search and copy source on the right. C#/TS/TSX/JSON/SQL line-oriented coloring, line numbers on ordinary files; large files use plain-text fallback with match line indication. Manifest itself is viewable. No compare, apply, export or arbitrary path.
- Existing completed Phase03 outputs use the same format. If you intentionally want to retain previous runs in this new installation, after stopping both processes copy only the complete non-linked run directories from old `Server/GeneratedOutput/` to the new one. Not required. Never copy `.pending-*`. Keep output separate when changing database/server configuration; latest recovery is by initiating PageID, not a cross-database registry. The output folder is local developer-owned, not public.
- API: `GET /api/generation/output/latest?pageId=...`, `GET /api/generation/output/{runId}/tree`, `GET /api/generation/output/{runId}/file?path=<URL encoded manifest relative path>`; Development loopback only. No new database migration.
- `npm run test:output` is additional offline regression. Native fixture and local browser acceptance are required before declaring runtime verified.
