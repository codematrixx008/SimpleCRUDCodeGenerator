using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ptsOffice.Api.Infrastructure.UserContext;
using ptsOffice.Api.Modules.Auth;

namespace ptsOffice.Api.Modules.Notifications;

internal static class NotificationOperatorAccess
{
    public static bool CanView(IConfiguration configuration, ClaimsPrincipal principal) =>
        principal.GetLocalUserId() > 0 &&
        configuration.GetValue("Notifications:Operations:Enabled", true) &&
        (principal.IsAllowedOperator(configuration, "Notifications:Operations") ||
         (configuration.GetSection("Notifications:OperatorUserIds").Get<int[]>() ?? [])
             .Contains(principal.GetLocalUserId()));
}

[ApiController]
[Authorize(AuthenticationSchemes = AuthSession.Scheme)]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
[Route("api/notifications/operations")]
public sealed class NotificationOperationsController(INotificationOperationsService operations,
    NotificationConnections connections, IConfiguration configuration, IUtilLog log) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> Status(CancellationToken ct)
    {
        await using var diagnosticScope = await log.TrackAsync(nameof(NotificationOperationsController), nameof(Status));
        try
        {
            var user = NotificationAccountScope.Require(HttpContext, LocalizedAccount.UserId(User));
            if (!NotificationOperatorAccess.CanView(configuration, User))
                return Forbid(AuthSession.Scheme);
            var snapshot = await operations.ReadStatus(ct);
            var status = snapshot.Status;
            var alerts = snapshot.Alerts;
            return Ok(new
            {
                viewerUserId = user,
                status.Work,
                status.Failed,
                status.Schedule,
                connections = connections.Snapshot().Length,
                alerts
            });

        }
        catch (Exception exception)
        {
            diagnosticScope.Failed(exception);
            throw;
        }
    }
}

