using System.Data;
using System.Text.Json;
using Dapper;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Options;
using ptsOffice.Api.Configuration;
using ptsOffice.Api.Infrastructure.Database;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Modules.Auth;
using ptsOffice.Api.Modules.Exports;

namespace ptsOffice.Api.Modules.Grids;
/// <summary>Thin JSON/SP transport only. No planner, compiler or SQL string composition in C#.</summary>
public sealed class GridRepository(SqlConnectionFactory connections, IUtilLog? appLog = null, IHttpContextAccessor? context = null, IOptionsMonitor<GridQueryOptions>? options = null) : IGridRepository, IGridExportReader
{
    private GridQueryOptions Settings => options?.CurrentValue ?? new GridQueryOptions();

    private static readonly HashSet<string> Operations = new(StringComparer.Ordinal)
    {
        "Query",
        "Chooser",
        "Distinct",
        "Export"
    };
    private async Task<JsonElement> Execute(string operation, JsonElement request, CancellationToken cancellationToken, int? demoUserId)
    {
        if (!Operations.Contains(operation))
            throw new ApiProblem(400, "Unsupported GridId operation");
        var gridId = GridQueryInput.RequiredId(request, "GridId");
        if (gridId is 1021 or 1022 && operation is not ("Query" or "Chooser" or "Distinct"))
            throw new ApiProblem(403, "Diagnostic exports are not enabled.");
        if (gridId is 1024 or 1025 or 1026 or 1027 or 1028 or 1029 && operation == "Export")
            throw new ApiProblem(403, "Administration exports are not enabled.");
        if (gridId is >= 1033 and <= 1041)
        {
            var localUser = context?.HttpContext?.User.GetLocalUserId() ?? 0;
            if (operation is not ("Query" or "Chooser" or "Distinct") || localUser <= 0 || localUser != demoUserId)
                throw new ApiProblem(403, "Authenticated personal notification access is required.");
            if ((gridId is 1037 or 1039 or 1040) && (context?.HttpContext is not { } http || !http.User.HasRoleCode(AccountRoleClaims.AdministratorCode) ||
                !http.RequestServices.GetRequiredService<IConfiguration>().GetValue("Notifications:Publishing:Enabled", false)))
                throw new ApiProblem(403, "Administrator publishing access required.");
        }
        var settings = Settings;
        var procedure = settings.ExecutionProcedure;
        if (operation == "Query" && int.TryParse(GridQueryInput.Property(request, "PageSize").ToString(), out var pageSize)
            && pageSize > settings.MaxPageSize)
            throw new ApiProblem(400, "Invalid pagination");
        var scopeMode = GridQueryInput.Property(request, "ScopeMode");
        if (scopeMode.ValueKind is not (JsonValueKind.Undefined or JsonValueKind.Null))
            throw new ApiProblem(400, "Unsupported GridId scope mode");
        var raw = request.GetRawText();
        if (raw.Length > 262144)
            throw new ApiProblem(413, "GridId request too large");
        await using var db = connections.Create();
        await db.OpenAsync(cancellationToken);
        if (gridId == 1026)
        {
            var session = context?.HttpContext?.User.FindFirst("pts_session_id")?.Value;
            var sessionId = Guid.TryParse(session, out var parsedSession) ? parsedSession : Guid.Empty;
            await DbCommandAdapter.ForOwnedConnection(db, null, cancellationToken).ExecuteAsync("DECLARE @id int=(SELECT RecordId FROM dbo.UserSessions WHERE UserId=@userId AND SessionId=@sessionId); EXEC sys.sp_set_session_context @key=N'CurrentSessionRecordId',@value=@id;", new
            {
                userId = demoUserId,
                sessionId
            });
        }
        var parameters = new DynamicParameters();
        parameters.Add("Operation", operation, DbType.String, size: 20);
        parameters.Add("RequestJson", raw, DbType.String, size: -1);
        parameters.Add("UserId", demoUserId, DbType.Int32);
        parameters.Add("ResponseJson", dbType: DbType.String, direction: ParameterDirection.Output, size: -1);
        try
        {
            await DbCommandAdapter.ForOwnedConnection(db, null, cancellationToken, gridId is 1021 or 1022 ? settings.DiagnosticTimeoutSeconds : settings.ExecutionTimeoutSeconds)
                .ExecuteAsync(procedure, parameters, CommandType.StoredProcedure);
        }
        catch (SqlException ex) when (gridId is 1021 or 1022 && cancellationToken.IsCancellationRequested && ex.Number == 0)
        {
            // SqlClient may report caller cancellation as SQL error 0 rather than TaskCanceledException.
            throw new OperationCanceledException("Diagnostic grid read cancelled.", ex, cancellationToken);
        }
        catch (SqlException ex) when (ex.Number == 51202 && ex.Message.StartsWith("Unregistered GridId", StringComparison.Ordinal))
        {
            throw new ApiProblem(404, "Unregistered GridId");
        }
        var response = parameters.Get<string>("ResponseJson");
        if (string.IsNullOrWhiteSpace(response))
            throw new ApiProblem(502, "Stored Procedure returned an empty response");
        using var json = JsonDocument.Parse(response);
        if (json.RootElement.ValueKind != JsonValueKind.Object)
            throw new ApiProblem(502, "Stored Procedure returned invalid JSON");
        return json.RootElement.Clone();
    }

    async Task IGridExportReader.ReadExport(GridExportCriteria request, int userId, int limit, Func<SqlDataReader, Task> consume, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(GridRepository), nameof(IGridExportReader.ReadExport));
        try
        {
            if (request.GridId is >= 1033 and <= 1041)
                throw new ApiProblem(403, "Notification exports are disabled.");
            var json = request.Query.ToJsonString();
            if (json.Length > 262144)
                throw new ApiProblem(413, "GridId request too large");
            await using var db = connections.Create();
            await db.OpenAsync(ct);
            var settings = Settings;
            await using var command = new SqlCommand(settings.ExecutionProcedure, db)
            {
                CommandType = CommandType.StoredProcedure,
                CommandTimeout = settings.ExecutionTimeoutSeconds
            };
            command.Parameters.Add("@Operation", SqlDbType.NVarChar, 20).Value = "ExportRows";
            command.Parameters.Add("@RequestJson", SqlDbType.NVarChar, -1).Value = json;
            command.Parameters.Add("@UserId", SqlDbType.Int).Value = userId;
            command.Parameters.Add("@ResponseJson", SqlDbType.NVarChar, -1).Direction = ParameterDirection.Output;
            command.Parameters.Add("@ExportDateColumnId", SqlDbType.Int).Value = (object?)request.DateColumnId ?? DBNull.Value;
            command.Parameters.Add("@ExportFromUtc", SqlDbType.DateTime2).Value = (object?)request.FromUtc ?? DBNull.Value;
            command.Parameters.Add("@ExportUntilUtc", SqlDbType.DateTime2).Value = (object?)request.UntilUtc ?? DBNull.Value;
            command.Parameters.Add("@ExportMaxRows", SqlDbType.Int).Value = limit;
            await using var reader = await command.ExecuteReaderAsync(ct);
            await consume(reader);
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    // Read Operations

    public async Task<JsonElement> Query(JsonElement request, CancellationToken ct, int? userId = null)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(GridRepository), nameof(Query));
        try
        {
            return MethodLogScope.Result<JsonElement>(_methodLog, await (Execute("Query", request, ct, userId)));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    public async Task<JsonElement> Chooser(int gridId, CancellationToken ct, int? userId = null)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(GridRepository), nameof(Chooser));
        try
        {
            return MethodLogScope.Result<JsonElement>(_methodLog, await (Execute("Chooser", JsonSerializer.SerializeToElement(new
            {
                GridId = gridId
            }), ct, userId)));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    public async Task<JsonElement> Distinct(JsonElement request, CancellationToken ct, int? userId = null)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(GridRepository), nameof(Distinct));
        try
        {
            return MethodLogScope.Result<JsonElement>(_methodLog, await (Execute("Distinct", request, ct, userId)));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    public async Task<JsonElement> Export(JsonElement request, CancellationToken ct, int? userId = null)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(GridRepository), nameof(Export));
        try
        {
            return MethodLogScope.Result<JsonElement>(_methodLog, await (Execute("Export", request, ct, userId)));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

}
