# SmartOffice Code Generator V2 — Phase 05 project-wide generation
Cumulative source candidate: Metadata + Designer + core generation + Source Explorer + project-wide orchestration. Native build, SQL, actual rendering and browser acceptance remain unexecuted. Arbitrary Drawer/Custom non-SectionList roots do not have a canonical renderer in the V1 reference; they are explicit blockers, not silently skipped. No target host publication.

Extract into a new `D:\GitProjects\SimpleCRUDCodeGenerator\cg-v2-05` folder. Preserve earlier versions. Read RUN_GUIDE.md, ReleaseDocs/FRESH_DATABASE_SETUP.md, EXISTING_DATABASE_UPGRADE.md, TESTING_GUIDE.md and KNOWN_ISSUES.md. No new SQL upgrade. Use isolated compatible DB and a separate local draft/output identity for each DB.

## Quick start
1. Configure the existing compatible DB or follow the fresh SQL guide. Do not run SQL against an existing DB automatically.
2. Server: configure appsettings.Development.json, then `dotnet restore`, `dotnet build`, `dotnet run --launch-profile http`.
3. Project root: `npm ci`, `npm run build`, `npm run dev`. React localhost:5174; API localhost:5002/swagger.
4. Final Save all designs. File > Generate Project opens a project summary (no active Page required). Review design statuses, then Generate. Output is Server/GeneratedOutput/project-<UTC>-<GUID>/. Inspect source tree and files in the existing viewer.
5. Native acceptance and known limitations are in ReleaseDocs. All saved active candidates are considered; any blocked design stops the whole run. Existing completed Page runs remain on disk and readable by their original APIs, but the project popup recovers only project runs.
