using System.Globalization;
using System.Security.Claims;
using ptsOffice.Api.Infrastructure.RelatedRecords;
using ptsOffice.Api.Modules.Auth;

namespace ptsOffice.Api.Modules.Employees;

public sealed class EmployeeOwnerAccessPolicy(IConfiguration configuration) : IEntityOwnerAccessPolicy
{
    public string EntityTypeCode => "EMP";

    public bool IsCanonicalKey(string entityId) =>
        int.TryParse(entityId, NumberStyles.None, CultureInfo.InvariantCulture, out var id) && id > 0 &&
        id.ToString(CultureInfo.InvariantCulture) == entityId;

    // DN-01: only Employee Documents/Notes receive the local ADMIN role privilege.
    // Canonical key, existence and record ownership are checked by the caller.
    public (bool CanRead, bool CanWrite) AccessDocumentsNotes(ClaimsPrincipal user, string entityId)
    {
        if (user.GetLocalUserId() > 0 && user.HasRoleCode(AccountRoleClaims.AdministratorCode))
            return (true, true);

        return Access(user, entityId);
    }

    public (bool CanRead, bool CanWrite) Access(ClaimsPrincipal user, string entityId)
    {
        var own = user.HasClaim("pts_employee_id", entityId);
        var userCode = user.FindFirstValue("pts_user_code") ?? string.Empty;
        var grant = configuration.GetSection("DocumentsNotes:Grants").GetChildren()
            .FirstOrDefault(section => string.Equals(section.Key, userCode, StringComparison.OrdinalIgnoreCase))
            ?.GetSection(entityId);
        return (grant?.GetValue<bool?>("Read") ?? own,
            grant?.GetValue<bool?>("Write") ?? (own && configuration.GetValue("DocumentsNotes:AllowOwnEdit", true)));
    }
}
