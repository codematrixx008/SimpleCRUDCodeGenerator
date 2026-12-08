using System.Globalization;
using System.Security.Claims;
using ptsOffice.Api.Infrastructure.Http;

namespace ptsOffice.Api.Infrastructure.UserContext;

internal static class LocalizedAccount
{
    public static int UserId(ClaimsPrincipal user)
    {
        if (user.Identity?.IsAuthenticated != true ||
            !int.TryParse(user.FindFirst("pts_user_id")?.Value, NumberStyles.None, CultureInfo.InvariantCulture, out var id) || id <= 0)
            throw new ApiProblem(403, "The authenticated account is not linked to a PTS user.");
        return id;
    }

    public static void RequireEmployee(ClaimsPrincipal user, int employeeId)
    {
        _ = UserId(user);
        if (!user.HasClaim("pts_employees", "all") &&
            !user.HasClaim("pts_employee_id", employeeId.ToString(CultureInfo.InvariantCulture)))
            throw new ApiProblem(403, "Employee translation is outside this account's access scope.");
    }
}
