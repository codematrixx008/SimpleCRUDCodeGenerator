using System.Data;
using System.Data.Common;
using Dapper;
using Microsoft.Data.SqlClient;
using ptsOffice.Api.Shared.Application;

namespace ptsOffice.Api.Infrastructure.Database;

/// <summary>
/// Scoped owner of ordinary database commands and opt-in coordinated transactions.
/// The borrowed adapter remains only for explicitly owned provider-specific workflows.
/// </summary>
public sealed class DbExecutor(SqlConnectionFactory connections) : IWriteExecutor
{
    private readonly AsyncLocal<TransactionFlow?> current = new();
    public Task<T> ExecuteAsync<T>(Func<CancellationToken, Task<T>> work, CancellationToken ct,
        IsolationLevel isolation = IsolationLevel.ReadCommitted) => InTransaction(work, ct, isolation, false);

    public Task<T> ExecuteMasterDataAsync<T>(Func<CancellationToken, Task<T>> work, CancellationToken ct) =>
        InTransaction(work, ct, IsolationLevel.ReadCommitted, true);

    private void EnsureNoBoundary()
    {
        if (current.Value is not null)
            throw new InvalidOperationException("Nested database transaction boundaries are not supported.");
    }

    internal void EnsureTransaction(bool masterData = false)
    {
        var flow = current.Value ?? throw new InvalidOperationException("An active coordinated transaction is required.");
        flow.EnsureActive();
        if (masterData && !flow.MasterData)
            throw new InvalidOperationException("The MasterData transaction boundary is required.");
    }

    private async Task<T> InTransaction<T>(Func<CancellationToken, Task<T>> work, CancellationToken ct,
        IsolationLevel isolation, bool masterData)
    {
        ArgumentNullException.ThrowIfNull(work);
        EnsureNoBoundary();
        ct.ThrowIfCancellationRequested();
        await using var connection = connections.Create();
        await connection.OpenAsync(ct);
        await using var transaction = (SqlTransaction)await connection.BeginTransactionAsync(isolation, ct);
        var flow = new TransactionFlow(connection, transaction, ct, masterData);
        current.Value = flow;
        try
        {
            if (masterData) await MasterDataWrite.Lock(connection, transaction, ct);
            var result = await work(ct);
            // Close admission before commit. An outstanding command indicates an
            // incorrectly unawaited operation; drain it and roll back instead.
            if (await flow.CloseAndDrainAsync())
                throw new InvalidOperationException("A database command was still running at transaction completion.");
            ct.ThrowIfCancellationRequested();
            await transaction.CommitAsync(ct);
            return result;
        }
        catch
        {
            await flow.CloseAndDrainAsync();
            try { await transaction.RollbackAsync(CancellationToken.None); }
            catch (Exception) { /* Preserve the original failure. */ }
            throw;
        }
        finally { current.Value = null; }
    }

    private async Task<T> Run<T>(Func<DbExecutionScope, Task<T>> work, CancellationToken ct, int? timeoutSeconds)
    {
        if (timeoutSeconds is <= 0) throw new ArgumentOutOfRangeException(nameof(timeoutSeconds));
        ct.ThrowIfCancellationRequested();
        var flow = current.Value;
        if (flow is not null)
        {
            flow.Enter();
            try
            {
                // Both the owning operation and any command-specific token can cancel the command.
                using var linked = CancellationTokenSource.CreateLinkedTokenSource(flow.Token, ct);
                linked.Token.ThrowIfCancellationRequested();
                return await work(DbCommandAdapter.ForOwnedConnection(flow.Connection, flow.Transaction, linked.Token, timeoutSeconds));
            }
            finally { flow.Exit(); }
        }
        await using var connection = connections.Create();
        await connection.OpenAsync(ct);
        return await work(DbCommandAdapter.ForOwnedConnection(connection, null, ct, timeoutSeconds));
    }

    // Provider bridge for existing transaction-aware validators and multi-table writers.
    // The callback must fully consume all results and must not call the owning executor recursively.
    internal async Task UseTransactionAsync(Func<SqlConnection, SqlTransaction, CancellationToken, Task> work, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(work);
        var flow = current.Value ?? throw new InvalidOperationException("An active coordinated transaction is required.");
        flow.Enter();
        try
        {
            using var linked = CancellationTokenSource.CreateLinkedTokenSource(flow.Token, ct);
            linked.Token.ThrowIfCancellationRequested();
            await work(flow.Connection, flow.Transaction, linked.Token);
        }
        finally { flow.Exit(); }
    }

    public Task<T?> ExecuteScalarAsync<T>(string sql, object? parameters = null, CancellationToken ct = default,
        CommandType? commandType = null, int? timeoutSeconds = null) =>
        Run(s => s.ScalarAsync<T>(sql, parameters, commandType), ct, timeoutSeconds);

    public Task<IEnumerable<T>> QueryAsync<T>(string sql, object? parameters = null, CancellationToken ct = default,
        CommandType? commandType = null, int? timeoutSeconds = null) =>
        Run(s => s.QueryAsync<T>(sql, parameters, commandType), ct, timeoutSeconds);

    public Task<T> QuerySingleAsync<T>(string sql, object? parameters = null, CancellationToken ct = default,
        CommandType? commandType = null, int? timeoutSeconds = null) =>
        Run(s => s.SingleAsync<T>(sql, parameters, commandType), ct, timeoutSeconds);

    public Task<T?> QuerySingleOrDefaultAsync<T>(string sql, object? parameters = null, CancellationToken ct = default,
        CommandType? commandType = null, int? timeoutSeconds = null) =>
        Run(s => s.SingleOrDefaultAsync<T>(sql, parameters, commandType), ct, timeoutSeconds);

    public Task<T> QueryFirstAsync<T>(string sql, object? parameters = null, CancellationToken ct = default,
        CommandType? commandType = null, int? timeoutSeconds = null) =>
        Run(s => s.FirstAsync<T>(sql, parameters, commandType), ct, timeoutSeconds);

    public Task<T?> QueryFirstOrDefaultAsync<T>(string sql, object? parameters = null, CancellationToken ct = default,
        CommandType? commandType = null, int? timeoutSeconds = null) =>
        Run(s => s.FirstOrDefaultAsync<T>(sql, parameters, commandType), ct, timeoutSeconds);

    public Task<int> ExecuteAsync(string sql, object? parameters = null, CancellationToken ct = default,
        CommandType? commandType = null, int? timeoutSeconds = null) =>
        Run(s => s.ExecuteAsync(sql, parameters, commandType), ct, timeoutSeconds);

    private sealed class TransactionFlow(SqlConnection connection, SqlTransaction transaction, CancellationToken token, bool masterData)
    {
        private readonly object gate = new();
        private TaskCompletionSource<bool>? running;
        private bool closed;
        internal SqlConnection Connection { get; } = connection;
        internal SqlTransaction Transaction { get; } = transaction;
        internal CancellationToken Token { get; } = token;
        internal bool MasterData { get; } = masterData;

        internal void EnsureActive()
        {
            lock (gate)
                if (closed) throw new InvalidOperationException("The database transaction has completed.");
        }

        internal void Enter()
        {
            lock (gate)
            {
                if (closed) throw new InvalidOperationException("The database transaction has completed.");
                if (running is not null) throw new InvalidOperationException("Parallel commands in one transaction are not supported.");
                running = new(TaskCreationOptions.RunContinuationsAsynchronously);
            }
        }

        internal void Exit()
        {
            lock (gate)
            {
                running!.SetResult(true);
                running = null;
            }
        }

        internal async Task<bool> CloseAndDrainAsync()
        {
            Task? outstanding;
            lock (gate)
            {
                closed = true;
                outstanding = running?.Task;
            }
            if (outstanding is null) return false;
            await outstanding;
            return true;
        }
    }

}

/// <summary>Non-owning adapter reserved for provider-owned special workflows.</summary>
internal static class DbCommandAdapter
{
    internal static DbExecutionScope ForOwnedConnection(DbConnection connection, DbTransaction? transaction,
        CancellationToken cancellationToken, int? timeoutSeconds = null)
    {
        ArgumentNullException.ThrowIfNull(connection);
        if (timeoutSeconds is <= 0)
            throw new ArgumentOutOfRangeException(nameof(timeoutSeconds), "Timeout must be positive.");
        return new DbExecutionScope(connection, transaction, cancellationToken, timeoutSeconds);
    }
}

/// <summary>
/// Borrowed, short-lived database command context. Only use inside the connection and
/// transaction owner's lifetime; never retain in a singleton or invoke after commit.
/// </summary>
public readonly struct DbExecutionScope
{
    private readonly DbConnection _connection;
    private readonly DbTransaction? _transaction;
    private readonly CancellationToken _cancellationToken;
    private readonly int? _timeoutSeconds;

    internal DbExecutionScope(DbConnection connection, DbTransaction? transaction,
        CancellationToken cancellationToken, int? timeoutSeconds)
    {
        _connection = connection;
        _transaction = transaction;
        _cancellationToken = cancellationToken;
        _timeoutSeconds = timeoutSeconds;
    }

    private CommandDefinition Command(string sql, object? parameters, CommandType? commandType) =>
        new(sql, parameters, _transaction, _timeoutSeconds, commandType,
            cancellationToken: _cancellationToken);

    public Task<T?> ScalarAsync<T>(string sql, object? parameters = null, CommandType? commandType = null) =>
        _connection.ExecuteScalarAsync<T>(Command(sql, parameters, commandType));

    public Task<IEnumerable<T>> QueryAsync<T>(string sql, object? parameters = null, CommandType? commandType = null) =>
        _connection.QueryAsync<T>(Command(sql, parameters, commandType));

    public Task<T?> SingleOrDefaultAsync<T>(string sql, object? parameters = null, CommandType? commandType = null) =>
        _connection.QuerySingleOrDefaultAsync<T>(Command(sql, parameters, commandType));

    /// <summary>Exactly one row. Retains Dapper's empty/multiple-row exceptions.</summary>
    public Task<T> SingleAsync<T>(string sql, object? parameters = null, CommandType? commandType = null) =>
        _connection.QuerySingleAsync<T>(Command(sql, parameters, commandType));

    /// <summary>First row; retains Dapper's empty-result exception.</summary>
    public Task<T> FirstAsync<T>(string sql, object? parameters = null, CommandType? commandType = null) =>
        _connection.QueryFirstAsync<T>(Command(sql, parameters, commandType));

    /// <summary>First row or default; does not impose single-row uniqueness.</summary>
    public Task<T?> FirstOrDefaultAsync<T>(string sql, object? parameters = null, CommandType? commandType = null) =>
        _connection.QueryFirstOrDefaultAsync<T>(Command(sql, parameters, commandType));

    public Task<int> ExecuteAsync(string sql, object? parameters = null, CommandType? commandType = null) =>
        _connection.ExecuteAsync(Command(sql, parameters, commandType));
}
