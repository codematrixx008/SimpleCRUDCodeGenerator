using System.Data;
using System.Text.Json;
using Dapper;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Options;
using ptsOffice.Api.Configuration;
using ptsOffice.Api.Infrastructure.Database;
using ptsOffice.Api.Infrastructure.Http;

namespace ptsOffice.Api.Modules.Grids;
internal sealed record StoredGridPreference(GridColumnPreference Preference, string OverrideVersion);
public sealed class GridPreferenceRepository(DbExecutor commands, SqlConnectionFactory connections, IUtilLog? appLog = null, GridMetadataCache? metadataCache = null, IOptionsMonitor<GridQueryOptions>? options = null) : IGridPreferenceRepository
{
    // Read Operations

    public async Task<object> Effective(int gridId, int? userId, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(GridPreferenceRepository), nameof(Effective));
        try
        {
            await using var db = connections.Create();
            var connectionIdentity = db.ConnectionString;
            await db.OpenAsync(ct);
            GridMetadata version;
            StoredGridPreference? stored;
            bool approved;
            // Single authoritative batch for account, current registration and current override.
            using (var result = await db.QueryMultipleAsync(new CommandDefinition("""
                SELECT CAST(CASE WHEN @UserId IS NULL OR EXISTS(SELECT 1 FROM dbo.Users WHERE UserId=@UserId AND IsActive=1)
                    THEN 1 ELSE 0 END AS bit);
                SELECT GridId,TableId,RowIdColumnId,OpenTabId,SchemaVersion,ExecutionMode,ExecutionRouteKey
                    FROM dbo.AppGrids WHERE GridId=@GridId;
                SELECT CAST(CASE WHEN EXISTS(SELECT 1 FROM dbo.AppGrids g JOIN dbo.AppTables t ON t.TableId=g.TableId
                    WHERE g.GridId=@GridId AND t.IsStandardGridSource=1 AND t.PrimaryKeyColumnId=g.RowIdColumnId
                      AND t.TableName NOT LIKE N'App%' AND t.TableName NOT LIKE N'User%'
                      AND t.TableName NOT LIKE N'Notification%' AND t.TableName NOT LIKE N'Document%' AND t.TableName NOT LIKE N'Profile%'
                      AND t.TableName NOT IN(N'Roles',N'Phones',N'Addresses',N'Notes',N'FileAsset'))
                    THEN 1 ELSE 0 END AS bit);
                SELECT PreferenceJson,RowVersion FROM dbo.AppGridUserPreferences WHERE GridId=@GridId AND UserId=@UserId;
                """, new { GridId = gridId, UserId = userId },
                commandTimeout: options?.CurrentValue.MetadataTimeoutSeconds ?? 30, cancellationToken: ct)))
            {
                if (!await result.ReadSingleAsync<bool>())
                    throw new ApiProblem(400, "Unknown or inactive UserId");
                version = await result.ReadSingleOrDefaultAsync<GridMetadata>() ?? throw new ApiProblem(404, "Unregistered GridId");
                approved = await result.ReadSingleAsync<bool>();
                var row = await result.ReadSingleOrDefaultAsync();
                stored = row is null ? null : ParseStored((string)row.PreferenceJson, (byte[])row.RowVersion);
            }
            async Task<GridCatalog> LoadCurrentCatalog()
            {
                // A cache fill must see one consistent catalog, including the version and all projections.
                await using var transaction = await db.BeginTransactionAsync(IsolationLevel.Serializable, ct);
                var current = await _metadata.LoadAsync(db, transaction, gridId, ct);
                if (current.Grid != version)
                    throw new ApiProblem(409, "Grid metadata changed; retry preference read");
                await transaction.CommitAsync(ct);
                return current;
            }

            var catalog = metadataCache is not null && approved && GridMetadataLoader.IsStandardId(gridId)
                ? await metadataCache.GetAsync(GridMetadataCache.Scope(db, connectionIdentity), version,
                    LoadCurrentCatalog, ct)
                : await LoadCurrentCatalog();
            if (catalog.Grid != version)
                throw new ApiProblem(409, "Grid metadata changed; retry preference read");
            var resolution = GridPreferenceResolver.Resolve(catalog, stored);
            return MethodLogScope.Result<object>(_methodLog, Wire(catalog, userId, resolution));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    // Write Operations

    // New typed application command overloads delegate to the existing atomic SQL flow.
    // No metadata validation is moved outside the serializable transaction.
    public Task<object> Save(SaveGridPreferenceCommand command, CancellationToken ct) =>
        Save(command.GridId, command.UserId, command.Body, command.ExpectedVersion, ct);

    public Task<object> Reset(ResetGridPreferenceCommand command, CancellationToken ct) =>
        Reset(command.GridId, command.UserId, command.ExpectedVersion, ct);

    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.General);
    private readonly GridMetadataLoader _metadata = new(connections, null, options);
    internal async Task<GridCatalog> Catalog(int gridId, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(GridPreferenceRepository), nameof(Catalog));
        try
        {
            return MethodLogScope.Result<GridCatalog>(_methodLog, await (_metadata.LoadAsync(gridId, ct)));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    internal async Task ValidateUser(int userId, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(GridPreferenceRepository), nameof(ValidateUser));
        try
        {
            var active = await commands.ExecuteScalarAsync<int>("SELECT COUNT(1) FROM dbo.Users WHERE UserId=@UserId AND IsActive=1", new
            {
                UserId = userId
            }, ct: ct);
            if (active == 0)
                throw new ApiProblem(400, "Unknown or inactive UserId");
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    internal async Task<StoredGridPreference?> Get(int gridId, int? userId, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(GridPreferenceRepository), nameof(Get));
        try
        {
            if (!userId.HasValue)
                return MethodLogScope.Result<StoredGridPreference?>(_methodLog, null);
            await ValidateUser(userId.Value, ct);
            await using var db = connections.Create();
            var row = await db.QuerySingleOrDefaultAsync(new CommandDefinition("SELECT PreferenceJson, RowVersion FROM dbo.AppGridUserPreferences WHERE GridId=@GridId AND UserId=@UserId", new
            {
                GridId = gridId,
                UserId = userId.Value
            }, cancellationToken: ct));
            if (row is null)
                return MethodLogScope.Result<StoredGridPreference?>(_methodLog, null);
            return MethodLogScope.Result<StoredGridPreference?>(_methodLog, ParseStored((string)row.PreferenceJson, (byte[])row.RowVersion));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    private static StoredGridPreference ParseStored(string json, byte[] version)
    {
        try
        {
            var preference = JsonSerializer.Deserialize<GridColumnPreference>(json, JsonOptions)
                ?? throw new JsonException("Missing preference object");
            return new(new(preference.VisibleColumnIds ?? [], preference.Widths ?? new()), Convert.ToBase64String(version));
        }
        catch (JsonException)
        {
            throw new InvalidOperationException("Invalid saved GridId preference JSON");
        }
    }

    internal static object Wire(GridCatalog catalog, int? userId, ResolvedGridPreference result) => new
    {
        GridId = catalog.Grid.GridId,
        UserId = userId,
        Source = result.Source,
        SchemaVersion = catalog.Grid.SchemaVersion,
        Reconciled = result.Reconciled,
        OverrideVersion = result.OverrideVersion,
        Preference = result.Preference
    };
    public async Task<object> Save(int gridId, int userId, JsonElement body, string? expectedVersion, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(GridPreferenceRepository), nameof(Save));
        try
        {
            await ValidateUser(userId, ct);
            await using var db = connections.Create();
            await db.OpenAsync(ct);
            await using var transaction = await db.BeginTransactionAsync(IsolationLevel.Serializable, ct);
            var catalog = await _metadata.LoadAsync(db, transaction, gridId, ct);
            var preference = GridPreferenceResolver.ParseWrite(catalog, body);
            var json = JsonSerializer.Serialize(preference, JsonOptions);
            try
            {
                var saved = await DbCommandAdapter.ForOwnedConnection(db, transaction, ct).SingleOrDefaultAsync<byte[]>("SELECT RowVersion FROM dbo.AppGridUserPreferences WITH (UPDLOCK,HOLDLOCK) WHERE GridId=@GridId AND UserId=@UserId", new
                {
                    GridId = gridId,
                    UserId = userId
                });
                if (saved is null)
                {
                    if (expectedVersion is not null)
                        throw new ApiProblem(409, "Preference version conflict");
                    await DbCommandAdapter.ForOwnedConnection(db, transaction, ct).ExecuteAsync("INSERT dbo.AppGridUserPreferences(GridId,UserId,PreferenceJson,SchemaVersionAtSave) VALUES(@GridId,@UserId,@Json,@Version)", new
                    {
                        GridId = gridId,
                        UserId = userId,
                        Json = json,
                        Version = catalog.Grid.SchemaVersion
                    });
                }
                else
                {
                    if (expectedVersion is null || expectedVersion != Convert.ToBase64String(saved))
                        throw new ApiProblem(409, "Preference version conflict");
                    await DbCommandAdapter.ForOwnedConnection(db, transaction, ct).ExecuteAsync("UPDATE dbo.AppGridUserPreferences SET PreferenceJson=@Json,SchemaVersionAtSave=@Version,UpdatedUtc=SYSUTCDATETIME() WHERE GridId=@GridId AND UserId=@UserId", new
                    {
                        GridId = gridId,
                        UserId = userId,
                        Json = json,
                        Version = catalog.Grid.SchemaVersion
                    });
                }

                await transaction.CommitAsync(ct);
            }
            catch (SqlException ex) when (ex.Number is 2601 or 2627)
            {
                throw new ApiProblem(409, "Preference was concurrently modified");
            }

            var stored = await Get(gridId, userId, ct);
            return MethodLogScope.Result<object>(_methodLog, Wire(catalog, userId, GridPreferenceResolver.Resolve(catalog, stored)));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    public async Task<object> Reset(int gridId, int userId, string? expectedVersion, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(GridPreferenceRepository), nameof(Reset));
        try
        {
            await ValidateUser(userId, ct);
            await using var db = connections.Create();
            await db.OpenAsync(ct);
            await using var tx = await db.BeginTransactionAsync(IsolationLevel.Serializable, ct);
            var catalog = await _metadata.LoadAsync(db, tx, gridId, ct);
            var saved = await DbCommandAdapter.ForOwnedConnection(db, tx, ct).SingleOrDefaultAsync<byte[]>("SELECT RowVersion FROM dbo.AppGridUserPreferences WITH (UPDLOCK,HOLDLOCK) WHERE GridId=@GridId AND UserId=@UserId", new
            {
                GridId = gridId,
                UserId = userId
            });
            if (saved is null && expectedVersion is not null)
                throw new ApiProblem(409, "Preference version conflict");
            if (saved is not null)
            {
                if (expectedVersion is null || expectedVersion != Convert.ToBase64String(saved))
                    throw new ApiProblem(409, "Preference version conflict");
                await DbCommandAdapter.ForOwnedConnection(db, tx, ct).ExecuteAsync("DELETE dbo.AppGridUserPreferences WHERE GridId=@GridId AND UserId=@UserId", new
                {
                    GridId = gridId,
                    UserId = userId
                });
            }

            await tx.CommitAsync(ct);
            return MethodLogScope.Result<object>(_methodLog, Wire(catalog, userId, GridPreferenceResolver.Resolve(catalog, null)));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }
}
