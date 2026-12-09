namespace ptsOffice.Api.Modules.Auth;

/// <summary>Public active role projection; contains no credentials.</summary>
public sealed record AccountRoleDto(int RoleId, string RoleCode, string RoleName);

/// <summary>Account credential projection for persistence/authentication only. Never expose this as HTTP JSON.</summary>
public sealed record Account(int UserId, string UserCode, string DisplayName, string? PasswordHash)
{
    public IReadOnlyList<AccountRoleDto> Roles { get; init; } = [];
}
internal sealed record WebSession(Guid SessionId, int UserId, string UserCode, string DisplayName, bool RememberMe, DateTime ExpiresUtc, DateTime AbsoluteExpiresUtc)
{
    public IReadOnlyList<AccountRoleDto> Roles { get; init; } = [];
}
public sealed record AccountActivation(long ActivationId, int UserId, string RecipientEmail);
