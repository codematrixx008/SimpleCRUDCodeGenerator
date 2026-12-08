using ptsOffice.Api.Modules.Notifications;
using ptsOffice.Api.Modules.Auth;
using ptsOffice.Api.Infrastructure.RelatedRecords;
using System.Text.Json;
using ptsOffice.Api.Infrastructure.Http;
using Microsoft.AspNetCore.Mvc;
using ptsOffice.Api.Infrastructure.UserContext;

namespace ptsOffice.Api.Modules.Grids;
[ApiController]
[Route("api/grids")]
public sealed class GridController : ControllerBase
{
    private static readonly JsonSerializerOptions ResponseJson = new(JsonSerializerDefaults.General);
    private readonly IGridQueryService _queries;
    private readonly EntityOwnerAccess _owners;
    public GridController(IGridQueryService queries, EntityOwnerAccess owners, ptsOffice.Api.Modules.ApplicationLogs.ApplicationLogContexts logContexts,
        ptsOffice.Api.Modules.ApplicationLogs.ApplicationLogsAccess logsAccess, ptsOffice.Api.Modules.Users.UserManagementAccess managementAccess, IUtilLog? appLog = null)
    {
        _queries = queries;
        _managementAccess = managementAccess;
        _logContexts = logContexts;
        _logsAccess = logsAccess;
        _owners = owners;
        _applicationLog = appLog;
    }

    [HttpPost("query")]
    public async Task<IActionResult> Query([FromBody] JsonElement input, CancellationToken cancellationToken)
    {
        await using var _methodLog = _applicationLog is null ? null : await _applicationLog.TrackAsync(nameof(GridController), nameof(Query));
        try
        {
            RequireManagementGrid(input);
            input = _logContexts.PrepareGrid(input, User);
            if (ptsOffice.Api.Modules.ApplicationLogs.ApplicationLogsAccess.IsViewerGrid(GridQueryInput.RequiredId(input, "GridId")))
            {
                Response.Headers.CacheControl = "no-store";
                HttpContext.Items["ApplicationLogViewerRead"] = true;
            }
            await RequireOwner(input, cancellationToken);
            var result = await _queries.QueryAsync(input, LocalizedAccount.UserId(User), cancellationToken);
            return MethodLogScope.Result<IActionResult>(_methodLog, WireResult(result));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    [HttpPost("chooser-metadata")]
    public async Task<IActionResult> Chooser([FromBody] JsonElement input, CancellationToken cancellationToken)
    {
        await using var _methodLog = _applicationLog is null ? null : await _applicationLog.TrackAsync(nameof(GridController), nameof(Chooser));
        try
        {
            RequireManagementGrid(input);
            var gridId = GridQueryInput.RequiredId(input, "GridId");
            if (ptsOffice.Api.Modules.ApplicationLogs.ApplicationLogsAccess.IsViewerGrid(gridId))
            {
                _logsAccess.Require(User);
                Response.Headers.CacheControl = "no-store";
                HttpContext.Items["ApplicationLogViewerRead"] = true;
            }
            return MethodLogScope.Result<IActionResult>(_methodLog, WireResult(await _queries.ChooserAsync(gridId, LocalizedAccount.UserId(User), cancellationToken)));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    [HttpPost("distinct-values")]
    public async Task<IActionResult> Distinct([FromBody] JsonElement input, CancellationToken cancellationToken)
    {
        await using var _methodLog = _applicationLog is null ? null : await _applicationLog.TrackAsync(nameof(GridController), nameof(Distinct));
        try
        {
            RequireManagementGrid(input);
            input = _logContexts.PrepareGrid(input, User);
            if (ptsOffice.Api.Modules.ApplicationLogs.ApplicationLogsAccess.IsViewerGrid(GridQueryInput.RequiredId(input, "GridId")))
            {
                Response.Headers.CacheControl = "no-store";
                HttpContext.Items["ApplicationLogViewerRead"] = true;
            }
            await RequireOwner(input, cancellationToken);
            return MethodLogScope.Result<IActionResult>(_methodLog, WireResult(await _queries.DistinctAsync(input, LocalizedAccount.UserId(User), cancellationToken)));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    [HttpPost("export")]
    public async Task<IActionResult> Export([FromBody] JsonElement input, CancellationToken cancellationToken)
    {
        await using var _methodLog = _applicationLog is null ? null : await _applicationLog.TrackAsync(nameof(GridController), nameof(Export));
        try
        {
            RequireManagementGrid(input);
            var gridId = GridQueryInput.RequiredId(input, "GridId");
            input = _logContexts.PrepareGrid(input, User);
            if (ptsOffice.Api.Modules.ApplicationLogs.ApplicationLogsAccess.IsViewerGrid(GridQueryInput.RequiredId(input, "GridId")))
            {
                Response.Headers.CacheControl = "no-store";
                HttpContext.Items["ApplicationLogViewerRead"] = true;
            }
            await RequireOwner(input, cancellationToken);
            return MethodLogScope.Result<IActionResult>(_methodLog,
                WireResult(await _queries.ExportAsync(input, gridId, LocalizedAccount.UserId(User), cancellationToken)));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    private void RequireManagementGrid(JsonElement input)
    {
        var gridId = GridQueryInput.RequiredId(input, "GridId");
        if (gridId is >= 1033 and <= 1041)
        {
            if (User.GetLocalUserId() <= 0)
                throw new ApiProblem(403, "Authenticated personal notification access is required.");
            NotificationAccountScope.Require(HttpContext, User.GetLocalUserId());
            if ((gridId is 1037 or 1039 or 1040) && (!User.HasRoleCode(AccountRoleClaims.AdministratorCode) ||
                !HttpContext.RequestServices.GetRequiredService<IConfiguration>().GetValue("Notifications:Publishing:Enabled", false)))
                throw new ApiProblem(403, "Administrator publishing access required.");
            Response.Headers.CacheControl = "no-store";
        }
        if (!ptsOffice.Api.Modules.Users.UserManagementAccess.IsManagementGrid(gridId))
            return;
        _managementAccess.Require(User);
        Response.Headers.CacheControl = "no-store";
    }

    private readonly ptsOffice.Api.Modules.Users.UserManagementAccess _managementAccess;
    private Task RequireOwner(JsonElement input, CancellationToken ct) => _owners.RequireGrid(User, input, ct);

    internal static JsonResult WireResult(object value)
    {
        // GridId wire names are case-sensitive; preserve Data.Rows and Schema.Columns.
        return new JsonResult(value, ResponseJson);
    }

    private readonly IUtilLog? _applicationLog;
    private readonly ptsOffice.Api.Modules.ApplicationLogs.ApplicationLogContexts _logContexts;
    private readonly ptsOffice.Api.Modules.ApplicationLogs.ApplicationLogsAccess _logsAccess;
}
