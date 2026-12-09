using ptsOffice.Api.Modules.Auth;
using ptsOffice.Api.Modules.Notifications;
using ptsOffice.Api.Infrastructure.Http;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc;
using ptsOffice.Api.Infrastructure.UserContext;

namespace ptsOffice.Api.Modules.Grids;
[ApiController]
[Route("api/grids/{gridId:int}/preferences")]
public sealed class GridPreferencesController(IGridPreferenceService preferences, ptsOffice.Api.Modules.ApplicationLogs.ApplicationLogsAccess logAccess, ptsOffice.Api.Modules.Users.UserManagementAccess managementAccess, IUtilLog? appLog = null) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> Get(int gridId, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(GridPreferencesController), nameof(Get));
        try
        {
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
            if (ptsOffice.Api.Modules.Users.UserManagementAccess.IsManagementGrid(gridId))
            {
                managementAccess.Require(User);
                Response.Headers.CacheControl = "no-store";
            }
            if (ptsOffice.Api.Modules.ApplicationLogs.ApplicationLogsAccess.IsViewerGrid(gridId))
            {
                logAccess.Require(User);
                Response.Headers.CacheControl = "no-store";
                HttpContext.Items["ApplicationLogViewerRead"] = true;
            }
            return MethodLogScope.Result<IActionResult>(_methodLog, GridController.WireResult(await preferences.EffectiveAsync(gridId, LocalizedAccount.UserId(User), ct)));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    [HttpPut]
    public async Task<IActionResult> Put(int gridId, [FromBody] JsonElement body, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(GridPreferencesController), nameof(Put));
        try
        {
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
            if (ptsOffice.Api.Modules.Users.UserManagementAccess.IsManagementGrid(gridId))
            {
                managementAccess.Require(User);
                Response.Headers.CacheControl = "no-store";
            }
            if (ptsOffice.Api.Modules.ApplicationLogs.ApplicationLogsAccess.IsViewerGrid(gridId))
            {
                logAccess.Require(User);
                Response.Headers.CacheControl = "no-store";
                HttpContext.Items["ApplicationLogViewerRead"] = true;
            }
            return MethodLogScope.Result<IActionResult>(_methodLog, GridController.WireResult(await preferences.SaveAsync(gridId, LocalizedAccount.UserId(User), body, GridPreferenceHeaders.ExpectedVersion(Request.Headers["If-Match"].ToString()), ct)));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    [HttpDelete]
    public async Task<IActionResult> Delete(int gridId, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(GridPreferencesController), nameof(Delete));
        try
        {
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
            if (ptsOffice.Api.Modules.Users.UserManagementAccess.IsManagementGrid(gridId))
            {
                managementAccess.Require(User);
                Response.Headers.CacheControl = "no-store";
            }
            if (ptsOffice.Api.Modules.ApplicationLogs.ApplicationLogsAccess.IsViewerGrid(gridId))
            {
                logAccess.Require(User);
                Response.Headers.CacheControl = "no-store";
                HttpContext.Items["ApplicationLogViewerRead"] = true;
            }
            return MethodLogScope.Result<IActionResult>(_methodLog, GridController.WireResult(await preferences.ResetAsync(gridId, LocalizedAccount.UserId(User), GridPreferenceHeaders.ExpectedVersion(Request.Headers["If-Match"].ToString()), ct)));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }
}
