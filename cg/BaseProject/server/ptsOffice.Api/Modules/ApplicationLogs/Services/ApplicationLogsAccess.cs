using System.Security.Claims;
using ptsOffice.Api.Modules.Auth;
using ptsOffice.Api.Infrastructure.Http;

namespace ptsOffice.Api.Modules.ApplicationLogs;

/// <summary>Viewer-only local account/role gate. Does not grant business access.</summary>
public sealed class ApplicationLogsAccess(IConfiguration configuration)
{
    public bool CanView(ClaimsPrincipal user) => user.IsAllowedOperator(configuration, "ApplicationLogViewer");

    public int Require(ClaimsPrincipal user)
    {
        if (user.Identity?.IsAuthenticated != true)
            throw new ApiProblem(401, "Sign in to continue.");
        if (!CanView(user))
            throw new ApiProblem(403, "Application log access is restricted.");
        return user.GetLocalUserId();
    }

    public static bool IsViewerGrid(int gridId) => gridId is 1021 or 1022;
}
