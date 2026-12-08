using System.Security.Claims;
using ptsOffice.Api.Modules.Auth;

namespace ptsOffice.Api.Modules.Notifications;

public static class NotificationPublishingAccess
{
    public static bool CanDelegate(IConfiguration configuration, ClaimsPrincipal user) =>
        configuration.GetValue("Notifications:Publishing:Enabled", false) &&
        configuration.GetValue("Notifications:Publishing:DelegatedEnabled", false) &&
        configuration.GetValue("Notifications:HrmsAudienceEnabled", false) &&
        user.GetLocalUserId() > 0 && user.HasAnyRoleCode(RoleCodes(configuration));

    public static string[] RoleCodes(IConfiguration configuration) =>
        configuration.GetSection("Notifications:Publishing:DelegatedRoleCodes").Get<string[]>() ?? [];
}
