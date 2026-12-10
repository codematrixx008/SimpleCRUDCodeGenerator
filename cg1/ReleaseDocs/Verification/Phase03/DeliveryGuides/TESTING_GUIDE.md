# Phase03 verification and acceptance
## Executed
See Verification/Phase03 logs: 4 metadata groups and 9 Designer groups pass; new strict TypeScript generation eligibility fixture and static engine/template/API/output wiring pass; 144 TS/TSX files parse and relative imports resolve. These do not execute C#, Scriban, SQL, browser or target project. Templates are byte-for-byte V1. Native SDK restore/compile, npm restore, real generation and runtime acceptance not completed.

## Native acceptance sequence
1. Follow RUN_GUIDE, restore/build API and frontend. Run `dotnet run --project tests/CodeGenerator.CoreGeneration.Tests -- .` from V2 project root (V1 Department snapshot, real Scriban renderer, legacy 23 and registered 23/31/39, write presence and Page independence, private writer path/hash tests; no SQL). Run `npm run test:metadata`, `npm run test:designer`, `npm run test:generation`.
2. Use isolated SQL DB and verify Phase02 schema. Open AppTables/AppColumns, verify read and final write/readback. Designer regression instructions preserved in Verification/Phase02/DeliveryGuides/TESTING_GUIDE.md.
3. Create Department standard Main Page with List, Detail, bound SectionDetail controls, approved 8-column placements. Confirm Draft causes no DB writes and Generate refuses pending drafts. Final Save All, reopen. File > Generate Project… > Generate; check exactly 23 source files + manifest, 9 C# and 14 React artifacts, no unresolved template tokens, no generated CSS, data/route/import line-up and review notes. Run twice; distinct complete run dirs. Verify every manifest hash.
4. If exercising MPM, bind Department2/3 to same compatible registered module; verify 31/39 files, 9 backend files, independent page IDs, shared service/model and selected sibling behavior. Test unsaved, stale revision and unsupported related-component cases: no output run for rejection.
5. Verify database metadata unchanged by Generate and no target host files modified. Rebuild CG after generation; no generated C# should enter CG compilation.
6. Separate target host integration/compilation and generated CRUD runtime tests are future scope; do not claim them as passed.
