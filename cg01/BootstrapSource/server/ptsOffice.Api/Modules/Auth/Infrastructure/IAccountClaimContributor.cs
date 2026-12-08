using System.Security.Claims;

namespace ptsOffice.Api.Modules.Auth;

public interface IAccountClaimContributor
{
    Task<IReadOnlyList<Claim>> GetClaimsAsync(int userId, CancellationToken ct);
    IReadOnlyDictionary<string, object?> PublicFields(ClaimsPrincipal principal) => new Dictionary<string, object?>();
}
