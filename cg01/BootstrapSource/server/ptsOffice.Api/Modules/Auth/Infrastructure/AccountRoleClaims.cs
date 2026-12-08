using System.Globalization;
using System.Security.Claims;

namespace ptsOffice.Api.Modules.Auth;

/// <summary>Only the validated local cookie identity participates in local operator authorization.</summary>
public static class AccountRoleClaims
{
    public const string RoleIdClaim = "pts_role_id";
    public const string AdministratorCode = "ADMIN";

    private static ClaimsIdentity? LocalIdentity(ClaimsPrincipal user) =>
        user.Identities.FirstOrDefault(identity => identity.IsAuthenticated && identity.AuthenticationType == AuthSession.Scheme);

    public static int GetLocalUserId(this ClaimsPrincipal user) =>
        int.TryParse(LocalIdentity(user)?.FindFirst("pts_user_id")?.Value, out var id) && id > 0 ? id : 0;

    public static int[] GetRoleIds(this ClaimsPrincipal user) =>
        LocalIdentity(user)?.FindAll(RoleIdClaim).Select(claim =>
            int.TryParse(claim.Value, NumberStyles.None, CultureInfo.InvariantCulture, out var id) ? id : 0)
            .Where(id => id > 0).Distinct().OrderBy(id => id).ToArray() ?? [];

    public static string[] GetRoleCodes(this ClaimsPrincipal user) =>
        LocalIdentity(user)?.FindAll(ClaimTypes.Role).Select(claim => claim.Value)
            .Where(code => !string.IsNullOrWhiteSpace(code)).Distinct(StringComparer.OrdinalIgnoreCase)
            .OrderBy(code => code, StringComparer.OrdinalIgnoreCase).ToArray() ?? [];

    public static bool HasRoleId(this ClaimsPrincipal user, int id) => user.GetRoleIds().Contains(id);
    public static bool HasRoleCode(this ClaimsPrincipal user, string code) => user.GetRoleCodes().Contains(code, StringComparer.OrdinalIgnoreCase);
    public static bool HasAnyRoleId(this ClaimsPrincipal user, IEnumerable<int> ids) => user.GetRoleIds().Intersect(ids).Any();
    public static bool HasAllRoleIds(this ClaimsPrincipal user, IEnumerable<int> ids) => ids.All(user.HasRoleId);
    public static bool HasAnyRoleCode(this ClaimsPrincipal user, IEnumerable<string> codes) => user.GetRoleCodes().Intersect(codes, StringComparer.OrdinalIgnoreCase).Any();
    public static bool HasAllRoleCodes(this ClaimsPrincipal user, IEnumerable<string> codes) => codes.All(user.HasRoleCode);

    public static bool IsAllowedOperator(this ClaimsPrincipal user, IConfiguration configuration, string section) =>
        user.GetLocalUserId() > 0 && configuration.GetValue<bool>($"{section}:Enabled") &&
        ((configuration.GetSection($"{section}:AllowedUserIds").Get<int[]>() ?? []).Contains(user.GetLocalUserId()) ||
         user.HasAnyRoleId(configuration.GetSection($"{section}:AllowedRoleIds").Get<int[]>() ?? []) ||
         user.HasAnyRoleCode(configuration.GetSection($"{section}:AllowedRoleCodes").Get<string[]>() ?? []));
}
