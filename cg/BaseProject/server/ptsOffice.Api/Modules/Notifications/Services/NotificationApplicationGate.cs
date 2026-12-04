using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Modules.Auth;

namespace ptsOffice.Api.Modules.Notifications;

/// <summary>Enforces the persisted account lock on each authenticated API request.</summary>
public sealed class NotificationApplicationGate(RequestDelegate next)
{
    public async Task InvokeAsync(HttpContext context, NotificationActions notifications, NotificationModuleScope moduleScopes)
    {
        var request = context.Request;
        var userId = context.User.GetLocalUserId();
        if (userId > 0 && request.Path.StartsWithSegments("/api") && !HttpMethods.IsOptions(request.Method))
        {
            var path = (request.Path.Value ?? "").TrimEnd('/').ToLowerInvariant();
            if (!IsRecoveryRequest(request.Method, path) &&
                await notifications.HasApplicationLock(userId, IsWrite(request.Method, path), context.RequestAborted, moduleScopes.FromPath(path)))
                throw new ApiProblem(403, "A notification requires acknowledgement before using this application.",
                    code: "NOTIFICATION_ACTION_REQUIRED");
        }
        await next(context);
    }

    internal static bool IsRecoveryRequest(string method, string path)
    {
        if (HttpMethods.IsGet(method))
        {
            if (path is "/api/auth/me" or "/api/auth/me/observe" or "/api/auth/antiforgery" or
                "/api/auth/session/status" or "/api/notifications/restriction" or "/api/notifications/summary" or
                "/api/account/preferences" or "/api/health" or "/api/ready" or "/api/notifications/hub")
                return true;
        }
        if (HttpMethods.IsPost(method))
        {
            if (path is "/api/auth/logout" or "/api/auth/session/extend" or "/api/notifications/hub/negotiate" or "/api/notifications/hub")
                return true;
            var segments = path.Split('/', StringSplitOptions.RemoveEmptyEntries);
            return segments.Length == 4 && segments[0] == "api" && segments[1] == "notifications" &&
                long.TryParse(segments[2], out var id) && id > 0 && segments[3] == "actions";
        }
        // SignalR's transport may use POST/DELETE against the hub itself.
        return path == "/api/notifications/hub";
    }

    internal static bool IsWrite(string method, string path) =>
        !HttpMethods.IsGet(method) && !HttpMethods.IsHead(method) &&
        !(HttpMethods.IsPost(method) && path is ("/api/grids/query" or "/api/grids/chooser-metadata" or
            "/api/grids/distinct-values" or "/api/dropdown-options/query" or "/api/grids/export" or "/api/exports/download" or
            "/api/addresses/export" or "/api/phones/export"));
}
