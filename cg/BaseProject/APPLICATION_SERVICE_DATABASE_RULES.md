# AR-02 — Service and database execution rules

Approved D01–D03, 2 December 2026. Owner deferred intermediate native verification; source migration now includes all master-data workflows, ordinary buffered queries and applicable coordinated writes. Retained provider-owned boundaries are deliberate exceptions, not legacy public session APIs. Native build/SQL and targeted runtime acceptance remain open.

| Rule | Standard |
|---|---|
| SD-01 | Controllers use the module service for all data operations (source implemented application-wide; compiled/runtime acceptance open); preserve HTTP contracts and security adapters. |
| SD-02 | One flat primary repository per module; no base or generic repository. |
| SD-03 | In normal repositories inject DbExecutor and use Dapper-style methods; pass SQL, parameters, cancellation and optional command type/timeout. |
| SD-04 | DbExecutor is scoped; IWriteExecutor resolves the same instance. No singleton or hosted worker captures a scoped executor. |
| SD-05 | Ordinary statements own/dispose their connection; coordinated commands share the owning connection/transaction. |
| SD-06 | Service chooses `ExecuteAsync` or `ExecuteMasterDataAsync` for existing coordinated operations. Preserve actual isolation, SQL resource, order and timeout. |
| SD-07 | No public session passing, Require, manual LockAsync or Borrow in normal CRUD. Transaction-required methods enforce an active MasterData boundary. |
| SD-08 | No nested owning boundaries, concurrent commands on the same transaction, detached work or hidden retry. Await all work before boundary completion. |
| SD-09 | Rollback attempts use an independent token; preserve the original exception. No automatic uncertain-commit replay. |
| SD-10 | Preserve special provider-owned streaming, multiple result sets and independent logging/notification boundaries. LG-01 logging does not join business transactions. |
| SD-11 | `DbCommandAdapter.ForOwnedConnection` is internal and non-owning; reserve for provider-owned streaming/multi-result, file staging, explicit notification branches, independent logging and guarded existing validators/writers. `UseTransactionAsync` joins the owning transaction; never call owning APIs recursively within its callback. No public IWriteSession/SqlWriteExecutor/For/Borrow. |
| SD-12 | Preserve AR-01, AC-01, LG-01, NT-01, GT-16, all SQL/config/client contracts and Pending Hold. |
| SD-13 | Generator target is the current Department/Employee pattern; external generator implementation is deferred until native acceptance. |
| SD-14 | Source tests, compiled DI, real SQL rollback/lock and authenticated runtime are separate gates. Never mark blocked/unrun checks Passed. |

## Current verification evidence

Targeted native build/DI, SQL and representative authenticated API checks executed in `docs/verification/ar02-runtime-20261202/AR02_Final_Targeted_Runtime_Verification_Report_20261202.md`. Browser acceptance remains open. Evidence classes remain separate under SD-14; no architecture/lifetime/transaction rule changed.
