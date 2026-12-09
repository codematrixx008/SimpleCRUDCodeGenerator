using Dapper;
using Microsoft.Data.SqlClient;
using ptsOffice.Api.Infrastructure.Database;
using ptsOffice.Api.Infrastructure.Http;

namespace ptsOffice.Api.Infrastructure.RelatedRecords;
public sealed class RelatedRecordRepository(DbExecutor commands, IUtilLog? appLog = null) : IRelatedRecordRepository
{
    // Read Operations

    public async Task<T?> Get<T>(RelatedRecordDefinition spec, int id, CancellationToken ct)
        where T : class
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(RelatedRecordRepository), nameof(Get));
        try
        {
            spec.RequireId(id);
            return MethodLogScope.Result<T?>(_methodLog, await commands.QuerySingleOrDefaultAsync<T>($"SELECT {spec.Projection()} FROM {spec.TableName} WHERE [{spec.Key}] = @Id AND isDeleted = 0", new { Id = id }, ct: ct));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    // Write Operations

    public async Task<T> Create<T>(RelatedRecordDefinition spec, IReadOnlyDictionary<string, object?> input, CancellationToken ct)
        where T : class
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(RelatedRecordRepository), nameof(Create));
        try
        {
            var values = ToSqlValues(spec, input);
            return await ExecuteRelatedAsync<T>(async token =>
            {
                await ValidateOwner(spec, values, ct);
                var columns = string.Join(", ", values.Keys.Select(key => $"[{key}]"));
                var parameters = string.Join(", ", values.Keys.Select(key => $"@{key}"));
                var created = await commands.QuerySingleAsync<T>($"INSERT INTO {spec.TableName} ({columns}) OUTPUT {spec.Projection("INSERTED")} VALUES ({parameters})", new DynamicParameters(values), ct: ct);
                return MethodLogScope.Result<T>(_methodLog, created);
            }, ct, spec.OwnerFields.Length == 2);
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    public async Task<T?> Patch<T>(RelatedRecordDefinition spec, int id, IReadOnlyDictionary<string, object?> input, CancellationToken ct)
        where T : class
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(RelatedRecordRepository), nameof(Patch));
        try
        {
            spec.RequireId(id);
            var values = ToSqlValues(spec, input);
            return await ExecuteRelatedAsync<T?>(async token =>
            {
                var condition = $"[{spec.Key}] = @Id AND isDeleted = 0";
                var current = (IDictionary<string, object?>? )await commands.QuerySingleOrDefaultAsync<dynamic>($"SELECT {spec.Projection()} FROM {spec.TableName} WITH (UPDLOCK, HOLDLOCK) WHERE {condition}", new { Id = id }, ct: ct);
                if (current is null)
                    return MethodLogScope.Result<T?>(_methodLog, null);
                if (spec.OwnerFields.Length == 2)
                    await ValidateOwner(spec, new Dictionary<string, object?> { ["entityTypeId"] = current["entityTypeId"], ["entityId"] = current["entityId"] }, ct);
                foreach (var owner in spec.OwnerFields)
                {
                    if (values.Remove(owner, out var supplied) && !Equals(supplied, current[owner]))
                        throw InvalidField(owner, "Owner cannot change");
                }

                var parameters = new DynamicParameters(values);
                parameters.Add("Id", id);
                var changes = string.Join(", ", values.Keys.Select(key => $"[{key}] = @{key}"));
                var sql = values.Count == 0 ? $"SELECT {spec.Projection()} FROM {spec.TableName} WHERE {condition}" : $"UPDATE {spec.TableName} SET {changes} OUTPUT {spec.Projection("INSERTED")} WHERE {condition}";
                var result = await commands.QuerySingleAsync<T>(sql, parameters, ct: ct);
                return MethodLogScope.Result<T?>(_methodLog, result);
            }, ct, spec.OwnerFields.Length == 2);
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    public async Task<bool> Delete(RelatedRecordDefinition spec, int id, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(RelatedRecordRepository), nameof(Delete));
        try
        {
            spec.RequireId(id);
            if (spec.OwnerFields.Length != 2)
                return MethodLogScope.Result<bool>(_methodLog, await commands.ExecuteAsync($"UPDATE {spec.TableName} SET isDeleted = 1 WHERE [{spec.Key}] = @Id AND isDeleted = 0", new { Id = id }, ct: ct) != 0);
            return await commands.ExecuteMasterDataAsync<bool>(async token =>
            {
                var current = (IDictionary<string, object?>?)await commands.QuerySingleOrDefaultAsync<dynamic>(
                    $"SELECT {spec.Projection()} FROM {spec.TableName} WITH (UPDLOCK,HOLDLOCK) WHERE [{spec.Key}]=@Id AND isDeleted=0",
                    new { Id = id }, ct: ct);
                if (current is null) return MethodLogScope.Result<bool>(_methodLog, false);
                await ValidateOwner(spec, new Dictionary<string, object?> { ["entityTypeId"] = current["entityTypeId"], ["entityId"] = current["entityId"] }, ct);
                var deleted = await commands.ExecuteAsync($"UPDATE {spec.TableName} SET isDeleted=1 WHERE [{spec.Key}]=@Id AND isDeleted=0", new { Id = id }, ct: ct) != 0;
                return MethodLogScope.Result<bool>(_methodLog, deleted);
            }, ct);
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    private Task<T> ExecuteRelatedAsync<T>(Func<CancellationToken, Task<T>> work, CancellationToken ct, bool masterData) =>
        masterData ? commands.ExecuteMasterDataAsync(work, ct) : commands.ExecuteAsync(work, ct);

    // Defense in depth: even internal typed commands must use the server-side
    // allowlist before a property can be interpolated as a SQL identifier.
    private static Dictionary<string, object?> ToSqlValues(
        RelatedRecordDefinition spec, IReadOnlyDictionary<string, object?> input)
    {
        ArgumentNullException.ThrowIfNull(input);
        var allowed = new HashSet<string>(spec.Fields.Select(field => field.Name), StringComparer.Ordinal);
        var values = new Dictionary<string, object?>(StringComparer.Ordinal);
        foreach (var (name, value) in input)
        {
            if (!allowed.Contains(name) || !values.TryAdd(name, value))
                throw new InvalidOperationException("Invalid server-owned related-record field mapping.");
        }
        return values;
    }

    private async Task ValidateOwner(RelatedRecordDefinition spec, Dictionary<string, object?> values, CancellationToken ct)
    {
        var ownerField = spec.OwnerFields[0];
        if (values.TryGetValue("entityTypeId", out var typeId))
        {
            var entityId = values["entityId"] as string;
            if (!EntityOwnerAccess.ValidKey(entityId) || !await commands.ExecuteScalarAsync<bool>("""
                SELECT CAST(CASE WHEN EXISTS(SELECT 1 FROM dbo.RelatedEntityOwners WITH (HOLDLOCK)
                    WHERE EntityTypeId=@TypeId AND EntityId=@EntityId AND DATALENGTH(EntityId)=DATALENGTH(@EntityId)
                    AND AddressDirectory=1) THEN 1 ELSE 0 END AS bit);
                """, new { TypeId = typeId, EntityId = entityId }, ct: ct))
                throw InvalidField("entityId", "Choose a valid registered Address owner.");
            return;
        }

        if (values[ownerField] is string key && (!int.TryParse(key, out var canonicalId) || canonicalId <= 0 || canonicalId.ToString() != key))
            throw InvalidField(ownerField, "Choose a valid Employee owner.");
        var employee = await commands.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.Employee WITH (HOLDLOCK) WHERE employeeId = TRY_CONVERT(int,@EmployeeId)", new { EmployeeId = values[ownerField] }, ct: ct);
        if (employee == 0)
            throw InvalidField(ownerField, "Employee does not exist in the SQL directory");
    }

    private static ApiProblem InvalidField(string field, string message) => new(422, message, new Dictionary<string, string> { [field] = message });
}
