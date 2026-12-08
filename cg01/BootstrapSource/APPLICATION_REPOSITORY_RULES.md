# Application Repository Rules — AR-01 (2026-12-01)

This is the current mandatory repository standard for SmartOffice and the external Code Generator. It supersedes the earlier two-interface repository standard, without altering historical verification evidence.

| Rule | Required standard |
|---|---|
| REP-01 | One flat primary repository contract for each repository implementation. Keep independent business responsibilities separate. |
| REP-02 | Name the contract `I<Module>Repository` and the file accordingly, in the existing Data or infrastructure folder and namespace. |
| REP-03 | Implement `I<Module>Repository` directly on `<Module>Repository`. No generic base, legacy split aliases or unnecessary interface inheritance. |
| REP-04 | Group supported methods with simple comments: Read Operations, Write Operations, Validation Operations, Status Operations, Relationship Operations, Specialized Operations, Bulk Operations, in that order when applicable. No empty sections or invented operations. Preserve transactional locking and coordinated reads with writes. |
| REP-05 | Apply the same logical ordering to contract and implementation. Keep partial classes, private helpers and static field initialization safe; do not rewrite working SQL or method bodies to reorganize them. |
| REP-06 | Use one-line `builder.Services.AddScoped<IDepartmentRepository, DepartmentRepository>();` for ordinary registrations. Group by module; preserve lifetime. Only justified boundary aliases resolve the same scoped concrete instance. |
| REP-07 | Preserve complete method signatures, nullable types, parameters, defaults, constraints and behavior. Deduplicate exact equivalent signatures only. |
| REP-08 | Preserve service-owned transaction boundaries, scoped DbExecutor, locking, API/SQL contracts, cancellation, authorization and localization. AR-02 supersedes the old IWriteSession requirement; use APPLICATION_SERVICE_DATABASE_RULES.md. Do not merge unrelated contracts or provider adapters. |
| REP-09 | Existing narrow exceptions: internal `IAuthSessionStore` on AccountRepository (no widening of WebSession), and provider-specific `IGridExportReader` on GridRepository (no SQL reader exposure through IGridRepository). The public NotificationWebPush constructor retains its concrete AccountRepository dependency to keep the internal session boundary private. Each alias shares the same scoped implementation. No other exceptions without owner approval. |
| REP-10 | Generator emits one interface and matching implementation, typed supported operations only, correct service/controller injection and a single ordinary DI registration. No invented CRUD or unsupported generic contracts. |
| REP-11 | Remove retired production contracts and registrations. Historical docs, negative tests and the baseline comparison fixture can retain their exact old names. |
| REP-12 | Run source, compiled contracts, native build, DI and runtime gates separately. Reopen affected acceptance and record blockers in the living register; never promote source evidence to runtime acceptance. |

## Reference implementation

See `server/ptsOffice.Api/Modules/Departments/Data/IDepartmentRepository.cs`, `DepartmentRepository.cs`, `DepartmentsController.cs`, `DepartmentService.cs` and `Program.cs`. The existing write executor retains transaction ownership. DocumentRepository remains partial; application log and central dropdown contracts remain read-only; translations remain write-only. Existing authentication/notification service contracts are not generic repository interfaces.

## Verification

From the root: `node --test client/tests/ar01-repository.contract.test.cjs` checks the frozen AR-01 baseline signatures/body hashes, retired contracts, primary registrations and exceptions. Update its fixture only for owner-approved future contract or method-body changes, after comparing old/new behavior. Compile and run the .NET repository-contract smoke and all dependent smoke projects; verify actual scoped DI, fresh SQL, authenticated APIs and runtime. External Code Generator is not present here: its integration gate remains separate. Fresh database only; no migration or PowerShell; permissions remain Pending Hold.

## AR-02 current boundary

AR-02 source migration supersedes the Department-only pilot restriction. All seven coordinated master-data services use the scoped owning executor; controllers route through services; no public session/Borrow/Require API remains. Retain documented internal provider-owned exceptions. Targeted native/SQL evidence is in docs/verification/ar02-runtime-20261202/. Browser acceptance remains open. All canonical interfaces, matching operation order and one-line ordinary DI rules remain mandatory.
