using System.Globalization;
using System.Security.Claims;
using ptsOffice.Api.Infrastructure.Database;
using ptsOffice.Api.Modules.Auth;

namespace ptsOffice.Api.Modules.Employees;

public sealed class EmployeeAccountLink(DbExecutor commands) : IAccountClaimContributor
{
    public async Task<int?> FindUserIdAsync(int employeeId, CancellationToken ct)
    {
        return await commands.QuerySingleOrDefaultAsync<int?>("SELECT UserId FROM dbo.Employee WHERE EmployeeId=@employeeId", new { employeeId }, ct: ct);
    }

    public IReadOnlyDictionary<string, object?> PublicFields(ClaimsPrincipal principal) => new Dictionary<string, object?>
    {
        ["employeeId"] = int.TryParse(principal.FindFirst("pts_employee_id")?.Value, out var id) ? (int?)id : null
    };

    public async Task<IReadOnlyList<Claim>> GetClaimsAsync(int userId, CancellationToken ct)
    {
        var id = await commands.QuerySingleOrDefaultAsync<int?>("SELECT EmployeeId FROM dbo.Employee WHERE UserId=@userId AND IsActive=1", new { userId }, ct: ct);
        return id is int employeeId ? [new Claim("pts_employee_id", employeeId.ToString(CultureInfo.InvariantCulture))] : [];
    }
}
