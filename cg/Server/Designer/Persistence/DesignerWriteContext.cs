using CodeGenerator.Api.Models.Designer;
using Dapper;
using Microsoft.Data.SqlClient;

namespace CodeGenerator.Api.Repositories;

/// <summary>Transaction-scoped SQL executor; all commands share the same connection and cancellation token.</summary>
internal sealed class DesignerWriteContext(SqlConnection connection, SqlTransaction transaction, CancellationToken cancellationToken)
{
    public Task<int> ExecuteAsync(string sql, object? parameters = null) =>
        connection.ExecuteAsync(new CommandDefinition(sql, parameters, transaction, cancellationToken: cancellationToken));

    public Task<T> ScalarAsync<T>(string sql, object? parameters = null) =>
        connection.ExecuteScalarAsync<T>(new CommandDefinition(sql, parameters, transaction, cancellationToken: cancellationToken))!;

    public async Task<int[]> IdsAsync(string sql, object? parameters = null) =>
        (await connection.QueryAsync<int>(new CommandDefinition(sql, parameters, transaction, cancellationToken: cancellationToken))).ToArray();
}

/// <summary>Only request-local negative IDs may be allocated; positive identities are checked by the repository.</summary>
internal sealed class DesignerIdentityAllocator
{
    private readonly Dictionary<int, int> _ids = [];

    public DesignerIdentityAllocator(IEnumerable<int> requested, IEnumerable<int> existing, int minimum = 1, int maximum = int.MaxValue)
    {
        var used = existing.ToHashSet();
        var next = minimum;
        foreach (var id in requested.Where(id => id < 0).Distinct())
        {
            while (used.Contains(next))
            {
                if (next == maximum) throw new MetadataValidationException("Metadata ID range exhausted.");
                next++;
            }
            if (next > maximum) throw new MetadataValidationException("Metadata ID range exhausted.");
            _ids.Add(id, next);
            used.Add(next);
        }
    }

    public int Resolve(int id) => id > 0 ? id : _ids[id];
    public int? Resolve(int? id) => id.HasValue ? Resolve(id.Value) : null;
}
