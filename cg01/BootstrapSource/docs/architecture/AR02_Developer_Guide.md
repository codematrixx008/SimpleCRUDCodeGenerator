# AR-02 — Service and database developer guide

Status: source migration complete; prior targeted native/DI/SQL/API evidence retained (2 December). Browser acceptance remains open; 3 December source rechecks passed but native rerun was blocked. See current continuation report. All 18 routed controllers and seven master-data services are source-migrated. Use the owning executor for normal commands and coordinated callbacks. The internal provider adapter is only for specialized lifetime/transaction workflows. Follow the targeted runtime guide before production release.

## Controller

`DepartmentsController(IDepartmentService service, IUtilLog? appLog = null)` uses service for all four routes. The GET action retains original HTTP result mapping and LG-01 scope. Existing HTTP input readers and access checks stay intact.

Other migrated controllers forward read calls to existing module services; read-only ApplicationLog, EntityType and Toolbar have narrow service interfaces. For example:

```csharp
public sealed class CountriesController(ICountryService service, IUtilLog? appLog = null) : ControllerBase
// GET uses service.GetAsync(id, ct); service forwards to repository.GetAsync(id, ct).
```

Keep authorization/owner access, request parsing and HTTP mapping at their existing boundaries. All seven coordinated services now use session-free repository signatures.

## Repository

Inject `DbExecutor db`. Normal buffered read example:

```csharp
return await db.QuerySingleOrDefaultAsync<DepartmentDto>(
    $"SELECT {Projection} FROM dbo.Department WHERE Id=@Id",
    new { Id = id }, ct);
```

The supported SQL APIs are ExecuteScalarAsync<T>, QueryAsync<T>, QuerySingleAsync<T>, QuerySingleOrDefaultAsync<T>, QueryFirstAsync<T>, QueryFirstOrDefaultAsync<T>, ExecuteAsync. All take SQL, parameters, ct, optional commandType and timeoutSeconds. Use named `commandType: CommandType.StoredProcedure` for procedures; keep SQL parameterized. QueryAsync returns a buffered sequence. Preserve Dapper cardinality, null and output behavior.

## Service transaction

```csharp
return await executor.ExecuteMasterDataAsync(async token =>
{
    var values = DepartmentWriteRules.Create(command);
    return await repository.CreateAsync(values, token);
}, ct);
```

The service selects an existing transaction policy, not a connection/session. MasterData acquisition uses the original resource/timeout. `GetForUpdateAsync` and Save call `db.EnsureTransaction(masterData: true)` before SQL. Generic transaction is not sufficient for these operations. GET and DELETE are standalone outside a boundary. All SQL, UPDLOCK, rowVersion, validation precedence and LG-01 exception capture remain as in GT-16.

Always await each command. Do not nest owner calls or start background work inside a transaction. Private flow context rejects overlapping commands and use after completion; transaction owner drains a command still active when the callback exits and rolls back. Do not rely on this as a general task-tracking mechanism: completed/unobserved detached tasks cannot be safely inferred. Legacy public APIs and session types are removed. Use the internal `DbCommandAdapter.ForOwnedConnection` only within documented provider-owned workflows. For existing validators/writers requiring the active SQL transaction, `UseTransactionAsync` supplies guarded connection/transaction access; never nest owning calls inside it. Independent SQL logs and file fallback use their existing dedicated writers.

## Employee and repository-owned transactions

EmployeeService invokes one `ExecuteMasterDataAsync` callback. Authorize, row lock, rowVersion, reference validation, Save, account synchronization, manager notification and final read stay ordered. All participating repositories and helpers resolve the same scoped DbExecutor. Repository-owned coordinated writes (e.g. UserRole, AppChoice, Note, preferences) use the same owning boundary. Use standalone methods for ordinary single-statement CRUD. Preserve actual isolation and conditional lock policies; do not introduce locks for unrelated reads.

## Local verification

Use `docs/verification/ar02-source-20261202/AR02_Targeted_Runtime_Verification_Guide.md`. Build actual .NET, then test targeted commit/rollback, concurrency, guarded bridges, lock contention, independent logging and changed multi-table flows. Do not mistake source tests for SQL acceptance. External generator integration remains deferred.

## Runtime continuation

See `../verification/ar02-runtime-20261202/AR02_Final_Targeted_Runtime_Verification_Report_20261202.md` for real SQL/native evidence and remaining browser gates. The owning architecture is retained. Failure injection must use a disposable database; OUTPUT-without-INTO tables cannot accept the trigger fixture used on Employee, so test decorators throw after real account/notification SQL. SqlClient attention cancellation may retain its provider exception type. Never normalize or retry it merely to satisfy a fixture.
