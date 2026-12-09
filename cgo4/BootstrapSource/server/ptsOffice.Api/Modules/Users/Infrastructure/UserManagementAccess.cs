using System.Security.Claims;
using ptsOffice.Api.Modules.Auth;
using ptsOffice.Api.Infrastructure.Http;
namespace ptsOffice.Api.Modules.Users;
/// <summary>Interim local account/role operator gate; granular permissions are deferred.</summary>
public sealed class UserManagementAccess(IConfiguration configuration)
{
    public bool CanManage(ClaimsPrincipal user) => user.IsAllowedOperator(configuration, "UserManagement");

    public bool CanWrite(ClaimsPrincipal user) => CanManage(user) &&
        (user.HasRoleCode(AccountRoleClaims.AdministratorCode) ||
         (configuration.GetSection("UserManagement:AllowedUserIds").Get<int[]>() ?? []).Contains(user.GetLocalUserId()));

    // Role-based delegates must not grant themselves stronger authority or reset another operator.
    public void RequireOperatorWrite(ClaimsPrincipal user)
    {
        Require(user);
        if (!CanWrite(user))
            throw new ApiProblem(403, "Account and role changes require an administrator or explicitly trusted operator.");
    }

    public void Require(ClaimsPrincipal user)
    {
        if (user.Identity?.IsAuthenticated != true)
            throw new ApiProblem(401, "Sign in to continue.");
        if (!CanManage(user))
            throw new ApiProblem(403, "User management access is restricted.");
    }
    public static bool IsManagementGrid(int id) => id is 1024 or 1025 or 1026 or 1027 or 1028 or 1029;
}
