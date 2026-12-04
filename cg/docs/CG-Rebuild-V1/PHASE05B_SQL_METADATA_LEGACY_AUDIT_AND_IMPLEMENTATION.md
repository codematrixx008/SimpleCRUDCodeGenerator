# Phase 05B — SQL metadata capability audit and implementation

## Scope and authority

AR02 owner archive is authoritative. Existing business table is registered in AppTables/AppColumns before Designer. Do not generate physical table DDL or CRUD stored procedures. B05 already generates repository SQL from registered metadata. Normal Save/Generate uses the common database; Final Save owns the live metadata changes. The optional review artifact is for a separate prepared database and is never executed by the generator. No physical catalog input, no fresh database reset, no change to AR02 source, no target writes, no canonical Combined_Setup integration. This is source implementation, not runtime acceptance.

## A. Actual SQL audit and decisions

| ID | Source / capability | Decision |
|---|---|---|
| Q01 | AR02 SeedData/005_GridMetadata.sql: AppGrids (GridId, TableId, RowIdColumnId, OpenTabId, SchemaVersion, ExecutionMode, ExecutionRouteKey) | Adapt to committed snapshot |
| Q02 | Same seed: AppGridSources, AppGridColumns including presentation and search fields | Adapt; one Standard root, all registered columns |
| Q03 | SeedData/009_ApplicationHierarchy.sql: AppPages, AppTabs, AppSections, AppLayoutMappings | Adapt; preserve committed IDs and FK order |
| Q04 | 007_ToolbarActions.sql and DesignerToolbarWriter | Adapt saved action registrations, not runtime action implementations |
| Q05 | AppLayoutProperties extension migration 58 | Export saved settings as JSON; destination prerequisite |
| Q06 | AppTables, AppColumns and AppColumnProperties | Verify existing registration only; no create, update or delete |
| Q07 | 61_AppColumns_Sql_Properties.sql | Preserve manual metadata migration; verify all eight registered values |
| Q08 | DesignerGridWriter: live insert, update and removal; schema version bump | Reuse existing Final Save; no redundant deployment SQL on same DB |
| Q09 | DesignerHierarchyWriter: depth and FK insertion order | Reuse Depth; preserve layout coordinate values |
| Q10 | DesignerReadRepository.ReadCommittedMetadataAsync, GenerationMetadataReader | Reuse same committed snapshot |
| Q11 | USP_Grid_Execute / USP_Grid_ExecuteCore | Reuse existing procedures; no new per-module SP |
| Q12 | Standard Grid range 1010–1015 and 1042–1999, root source and PK checks | Enforce on export |
| Q13 | Grid export authorization (new GridIds > 1041 blocked by existing SP) | Preserve; separate policy decision |
| Q14 | Legacy FreshModuleMetadata.Render: full fresh seed, rejects collisions, includes table/column registration | Adopt ordering and whitelist pattern, not full seed or legacy resolver |
| Q15 | Legacy SqlMetadataDeployment.Render: existing-database update, optional structural replacement | Preserve source for reviewed migration feature; no automatic existing-row replacement |
| Q16 | Legacy grid-metadata.sql.sbn transaction/catch | Adapt in same StringBuilder composer, not separate pipeline |
| Q17 | SqlLiteralSerializer.Text | Direct reuse; no SQLCMD substitutions or multiline directive injection |
| Q18 | SqlReviewSourceValidator.Validate | Direct reuse existing SQL Server 2019 ScriptDom parser for review output |
| Q19 | MetadataTransactionLock | Reuse same resource name in emitted manual transaction; lock procedure is not catalog inspection |
| Q20 | SqlPhysicalContractProvider, SqlGenerationResolver, table.sql.sbn | Preserve physical DDL as future separate functionality; no physical discovery |
| Q21 | SqlFreshSetupAssembler, SqlProjectIntegration, DatabaseManifest, Combined_Setup | Preserve; no canonical deployment integration |
| Q22 | AppGridUserPreferences and other user state | Exclude |
| Q23 | Specialized grids, related sections, joined sources, dynamic dropdown/choice/lookup procedures, export/OpenAPI | Deferred; no arbitrary SP branches or policies |
| Q24 | Shared GridId runtime/type catalog, R02/R06/R12 | Retain Phase 05A same saved GridId; SQL01 uses same model |

## B. Implemented SQL01 contract

`database/Review/GeneratedMetadata/page-{PageId}-grid-{GridId}.sql` is staged and compared alongside the 23 individual module files and applicable shared files. SQL01 is a metadata artifact, not a 24th CRUD template. The same serializable application metadata snapshot drives all outputs. ModuleCodeGenerator invokes the composer in both workspace and developer snapshot preview paths; it retains stale metadata and host fingerprint checks and blocks Apply. The existing SQL review parser validates syntax before the script enters staging. A blocked or unsupported SQL export returns a review diagnostic and leaves ordinary source preview available.

The SQL script is a **guarded additive snapshot installer**, not an arbitrary upgrade tool. It requires exact registered AppTables / AppColumns / AppColumnProperties values for the table, including SQL extension flags, plus existing Designer infrastructure. Existing matching rows are no-ops; missing page/grid/section/layout rows can be installed with the exact captured IDs. Divergent values, additional scoped rows, foreign ownership, incomplete existing grid, invalid hierarchy or unsupported source topology block/rollback. A pre-existing grid must already have its full source/column set; no silent mutation of its effective schema or SchemaVersion. A new grid gets its captured SchemaVersion; existing exact-match grid retains its destination version. No new ID allocation. AR02 has no FK for AppGrids.OpenTabId; the grid row can be inserted before its List tab. An added future FK requires contract review. No automatic table or column insertion, no UPDATE or DELETE of metadata, no user state export. SQLCMD preprocessing is not invoked. The script uses XACT_ABORT, explicit transaction, existing named application metadata lock, UPDLOCK/HOLDLOCK scoped reads, TRY/CATCH rollback, existing database/system-database guard and byte-sensitive string comparison. ToolbarActionId is not exported because it is a destination identity; action capability itself must be compatible in target. Runtime action implementations are not generated.

## C. File-wise sequential plan and actual disposition

| Step | File | Work / result |
|---|---|---|
| P01 | AR02 references listed below | Reopened actual seed, DDL and Grid SP source; done |
| P02 | Legacy source listed below | Audited fresh/deploy/canonical/validator capabilities; done |
| P03 | GenerationMetadataReader and DesignerReadRepository | Reuse existing snapshot, no source changes |
| P04 | CommittedMetadataSql.cs | New scoped validation, prerequisite match, literal serialization, additive row composition |
| P05 | Same | Existing grid completeness, foreign layout/tab/section ownership guards, exact replay, captured hierarchy |
| P06 | Same | Transaction/rollback, shared lock, existing SQL parser |
| P07 | ModuleCodeGenerator.cs | Same-run composition and staging/comparison; blocked/review diagnostics, no Apply |
| P08 | FreshModelPreviewDialog.tsx | SQL tree icon, explicit review-only file notice |
| P09 | Existing StagingFileWriter, WorkspaceModelPreview | Reuse unchanged |
| P10 | test-rebuild-phase05b.py, verify_static.py, test-fresh-model-preview.cjs | Source contract and actual TS tree/diff tests |
| P11 | tests/CodeGenerator.Rebuild.Phase01/Program.cs | Native real renderer/parser, repeated generation, grid change, control move, escaping, invalid source test authored |
| P12 | Documentation, tracker, manifest | Updated; no ZIP |

## D. Acceptance scenarios

- T01 source scope: exactly nine metadata INSERT targets; table/columns/extensions verification only — static pass.
- T02 schema field names and FK order against AR02 DDL and approved migration — static pass.
- T03 standard Grid range, root, key and registered column matching — source guards present; native pending.
- T04 same-run SQL01 staging, file comparison and review warning — static wiring pass, actual TS tree/diff test passed; native generation pending.
- T05 repeat rendering produces byte-identical artifact — authored native fixture, not executed.
- T06 changed grid width/header, SQLCMD/quote escaping — authored native fixture, not executed.
- T07 control movement / page geometry change updates metadata SQL while backend model stays stable — authored native fixture, not executed.
- T08 unsupported related/joined sources — authored native fixture, not executed.
- T09 install absent page and grid in disposable prepared SQL database; verify all persisted rows — pending live.
- T10 exact replay; no duplicate rows or version changes — pending live.
- T11 conflicting IDs/rows/extra columns/shared grid — reject and rollback — pending live.
- T12 missing metadata extension, wrong table registration, source mismatch — reject and rollback — pending live.
- T13 metadata lock contention, forced SQL error, concurrent transaction — pending live.
- T14 normal Generate on common DB does not execute SQL; SQL file preview only — source static verified; live read-only HTTP acceptance pending.
- T15 generated metadata does not modify user preferences or shared procedures — source static pass; live verification pending.
- T16 AR02 new standard grid runtime query after manual approved deployment — pending native/live.

## E. Local test guidance (only after native generation acceptance)

1. Common development DB: register existing table/columns, manually install applicable approved Designer migrations (58–61, only as required), save Department or another eligible standard page. Generate and inspect SQL01 under database/Review/GeneratedMetadata. No SQL execution required against common DB.
2. For separate test DB: prepare matching registered AppTables/AppColumns/AppColumnProperties and approved extensions, use a backup, review script and confirm selected destination. Execute manually only after actual SQL generation/parser verification. On any conflict, rollback is expected; do not bypass guards.
3. Modify a grid header/width or control placement via Designer, Final Save and Generate again. SQL01 candidate content should change. An already installed but different snapshot requires separately approved migration; this phase does not auto-update or delete existing rows. The common DB already has the new settings.
4. Current environment lacks .NET SDK and live SQL database. Source tests do not execute the C# renderer, ScriptDom, SQL transaction, React app or live API. No production Apply or runtime-ready claim.

## F. Exact source inventory / SHA-256

| Source path | Audit purpose | SHA-256 |
|---|---|---|
| `Server/Generation/Resolvers/FreshModuleMetadata.cs` | Fresh seed including table and column registration; collision rejection; parent-before-child layout. | `f8c3ef9710000d618aba2cc8e33d7d501cb9309e2a57fb18ba2a9fd16b09d743` |
| `Server/Generation/Resolvers/SqlMetadataDeployment.cs` | Existing metadata deployment and replacement mode; explicit ownership scope; update/upsert and version bump. | `c2a637151211b3c5ffeac986821c767c823167c2873d0a472614648eb62434b6` |
| `Server/Generation/Resolvers/SqlGenerationResolver.cs` | Physical contract/target selection; not used. | `8bbbc0406c0bc1fed396c291f62642f44e8a0949cc301209d7b88198dc1b5015` |
| `Server/Generation/Renderers/SqlGenerationRenderer.cs` | Historical SQL template rendering; not used. | `759f14bdc72c8482a7a2b12a239a07e71921b7c11ab2b56d38205d9207ff256d` |
| `Server/Generation/Services/SqlGenerationService.cs` | Reviewed SQL artifacts and composition; no executor. | `34dc066066385aae593305c1c2431ca136bf4389819216d15a7fad6ab2ef34bc` |
| `Server/Generation/Serializers/SqlLiteralSerializer.cs` | Direct reuse: Unicode literals, quote escaping, SQLCMD-safe hex for control chars and $(). | `169f25192356c2e67a9bb9e3d78995c31f9dca7c68289348036f3a31cc4700c4` |
| `Server/Generation/Services/SqlFreshSetupAssembler.cs` | Historical Combined_Setup composition and 58–60 extension assembly; deferred. | `c3b068bcc0323e3673887db7b5c8108a0f9ed4a6270d2b7cc211a4508a06a966` |
| `Server/Generation/Services/SqlProjectIntegration.cs` | Canonical manifest, setup and navigation verification integration pinned to AC01; deferred. | `cf91b1c200ed873286c67a52c3b69cc95519c18a116b709245fa0334650414d7` |
| `Server/Output/Validators/SqlReviewSourceValidator.cs` | Direct reuse: SQL Server 2019 parser and SQLCMD directive rejection. | `06e72a82aed7407d3b784507501b2383fd0221070e72fa8966feab668d8af9d1` |
| `Server/Templates/SmartOffice/Sql/Tables/table.sql.sbn` | Historical physical table DDL; preserve. | `6943a074e608aebf8fb7acb6d036986f6ca7a220411f1f8d82ef9e19874fabab` |
| `Server/Templates/SmartOffice/Sql/Metadata/grid-metadata.sql.sbn` | Historical transaction wrapping; adapt pattern only. | `b05fff7d720f9e4172515d54b7aad92af9dc6038222ea12e8a7435cc059019bc` |
| `Server/Repositories/DesignerGridWriter.cs` | Authoritative live grid Save; existing schema revision bump and shared-grid checks. | `2b843ada971e99c2da633d6c059993861daaaa5adb5cdd689f92550a465b456e` |
| `Server/Repositories/DesignerHierarchyWriter.cs` | Authoritative page/hierarchy Save; direct reuse Depth. | `b0976e9389ff6633d4e8d5216d662c1176c505fabb57012cdbe575b846f0f5ca` |
| `Server/Repositories/DesignerToolbarWriter.cs` | Live toolbar Save and scoped removal/reorder; no modification. | `d5c57f998e1ee4736cc316750c37e6a1a920d04059e457e040e12a7bfd291897` |
| `Server/Repositories/DesignerReadRepository.cs` | Read committed layout, grid, toolbar rows. | `2d47830b9e78eac093e48674166222a5a9bb3a2aa447ea857e68119676b1a957` |
| `Server/Repositories/MetadataTransactionLock.cs` | Shared application metadata lock; same resource reused in offline SQL script. | `6cd62679db754f75bfb48966f597207e1cdbe331c3b752a7a694da268d218365` |
| `Server/Repositories/AppColumnsRepository.cs` | Joined AppColumns/AppColumnProperties projection used for prerequisites. | `c8d60a0eba2f8d457daeb3ff31e7c7178d07ca0ba193d7e155013b81428ec178` |
| `database/58_Designer_Layout_Extensions.sql` | Required layout extension; manual migration. | `951201ded248768417f087f30e88bacf9f369378a082d6facb5931f4e441fa7f` |
| `database/61_AppColumns_Sql_Properties.sql` | Eight SQL metadata properties; manual migration. | `9410b784eb6b5283c297578bc1870ece7ec2db23ce98dd87cb1a9f81972eeb7f` |
| `Server/Templates/SmartOffice/Reference/HRMS-AR02/files/database/SeedData/005_GridMetadata.sql` | Actual seed includes grid identity, source and grid columns; existing business registration separate. | `22e490c0ab56d9258bc9b19b61570f657b867cd21d898d4e779496cb18289acf` |
| `Server/Templates/SmartOffice/Reference/HRMS-AR02/files/database/SeedData/009_ApplicationHierarchy.sql` | Actual page/tab/section/layout seed with expected identity guards. | `9c35b9925c0caf84ca894fd81fffc38a44dc2f94df13dcc2214457c741c52c35` |
| `Server/Templates/SmartOffice/Reference/HRMS-AR02/files/database/SeedData/007_ToolbarActions.sql` | Existing toolbar definitions. | `727e99513ed40e2fb5f33287ea2ca80f3f12de89a0e4fd4d99bcc45dcacf4093` |
| `Server/Templates/SmartOffice/Reference/HRMS-AR02/files/database/Tables/021_AppGrids.sql` | GridId range, mode, version and OpenTabId; no OpenTabId FK in AR02. | `9078952b792e8880c1dcdc3adbb363f7aab812c5a315bc3a163332ad4aed9261` |
| `Server/Templates/SmartOffice/Reference/HRMS-AR02/files/database/Tables/AppGridColumns.sql` | Actual column properties and composite primary key. | `d296ec21bd4b68bad9c5b65ad0182a5cbb96826eea344cd35b319b820e3a6713` |
| `Server/Templates/SmartOffice/Reference/HRMS-AR02/files/database/Tables/AppGridSources.sql` | Actual source key and root source metadata. | `0d6a3c4e55e703cd780921641505332ebe1070a138ff8b8b12d3cc5a854984d6` |
| `Server/Templates/SmartOffice/Reference/HRMS-AR02/files/database/Tables/025_AppPages.sql` | Page identity and unique PageKey. | `36d31684239c8e24f1064656b3a8f8cb2f4dcc8a90a4b9ecc089f438fcf96198` |
| `Server/Templates/SmartOffice/Reference/HRMS-AR02/files/database/Tables/046_AppTabs.sql` | Tab to Grid FK. | `b259c252500f7da1f3bb95e35db5b9bb4fb52ecc3cd690daa8d9cadac8d999e2` |
| `Server/Templates/SmartOffice/Reference/HRMS-AR02/files/database/Tables/045_AppSections.sql` | Unique SectionName and Grid FK. | `4e02b92cfef6522c0e71f8b6c823b5fb5311083f5bd1704d4e7a6d8ff42183cd` |
| `Server/Templates/SmartOffice/Reference/HRMS-AR02/files/database/Tables/AppLayoutMappings.sql` | Layout parent and definition FKs; geometry constraints. | `db9e0b0919bea68a8a77ad7d357fbfe09f2d3e709a33491369c6185fa1d702cb` |
| `Server/Templates/SmartOffice/Reference/HRMS-AR02/files/database/Tables/ToolbarActions.sql` | Destination-owned identity; composite action/order uniqueness. | `c7e97395d095f6939495308c04a31c47b5212349d6a9812927ecb918988a4872` |
| `Server/Templates/SmartOffice/Reference/HRMS-AR02/files/database/Tables/020_AppColumns.sql` | AR02 original registration; 61 extensions are not in base. | `ca824b4a1b6948744bed8f32d053a96fa0106b62303a462142b27d88efce8f68` |
| `Server/Templates/SmartOffice/Reference/HRMS-AR02/files/database/Tables/AppColumnProperties.sql` | Actual properties including DECIMAL limits. | `a694847997c75db0603d1b00739be20713e13f676474ad8c9f0eebb15756e3ca` |
| `Server/Templates/SmartOffice/Reference/HRMS-AR02/files/database/Tables/007_AppTables.sql` | Table identity, key and Standard eligibility. | `ba94ad2c7ffe7b9a1ca3c4fc937188b8273c4a124410299b0d8226156a0393af` |
| `Server/Templates/SmartOffice/Reference/HRMS-AR02/files/database/StoredProcedures/001_USP_Grid_ExecuteCore.sql` | Generic Standard range; explicit export rejection and metadata-based query. | `b0a2f29d8f176dbf2c46e5521bcedcabb7d85fdf9fcf0538131deb2157d221f7` |
| `Server/Templates/SmartOffice/Reference/HRMS-AR02/files/database/StoredProcedures/USP_Grid_Execute.sql` | Shared entry point. | `98aa04d174fbe8fb30451404076a3a1ca3c8eb953000dd1bf9d048eb638731b1` |
| `Server/Templates/SmartOffice/Reference/HRMS-AR02/files/database/Utilities/Combined_Setup.sql` | Do not modify; approved canonical SQL remains unchanged. | `a42d868d175e597d4712130eec7fdd01935aaf1de5f8915ba4c49e07c22a25c5` |
| `Server/Templates/SmartOffice/Reference/HRMS-AR02/files/database/Utilities/DatabaseManifest.json` | Do not change automatically. | `646158bc313e9df468cb8997bafebc66509f508de92cab656e6d501ba9634129` |
| `Server/Templates/SmartOffice/Reference/HRMS-AR02/files/database/Tables/AppGridUserPreferences.sql` | User data not exported. | `285804a7e110a8a848cc3a88dd3c9b70be67fb9a04a2fb3fee74dbc3b272ee6b` |
