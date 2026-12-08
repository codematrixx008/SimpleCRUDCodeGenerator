# Phase 02 verification

- Exact input Phase 01B archive CRC passed; all 5,297 files matched existing working directory before edits.
- 11 catalog template paths and tokens checked statically. All 11 Department relative paths exist in AC01.
- `scripts/test-rebuild-phase02.py`: manual token probes for two new synthetic entities; strict TypeScript compilation against extracted AC01 schema/API contracts and test-only dependency declarations; no C#/Scriban execution.
- Existing preview tree/diff, metadata, validation, column properties, SQL property and line diff tests passed.
- Native fixture expanded to 11 files, actual Scriban rendering, C# syntax and semantic compilation against real shared contracts, source changes, rowversion, invalid schema deferral, and read-only target comparisons. Not run: SDK absent.
- Live DB, actual HTTP preview, full React build/browser and native .NET compilation remain pending. No SQL migration executed, no target writes or deletions. All legacy and Base sources retained.
- Cumulative source kept in working project; no new ZIP. Previous files backed up with relative hierarchy; see PHASE02_CHANGE_MANIFEST.json.

Commands from project root: `python docs/CG-Rebuild-V1/verify_static.py`, `python scripts/test-rebuild-phase02.py`, `node scripts/test-fresh-model-preview.cjs`. Native: `dotnet build Server/CodeGenerator.Api.csproj` and `dotnet run --project tests/CodeGenerator.Rebuild.Phase01 -- --fixture Server`.
