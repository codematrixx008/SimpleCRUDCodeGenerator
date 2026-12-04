namespace ptsOffice.Api.Modules.Users;
public sealed record UserSecurityDto(int Id, bool IsActive, bool IsSignInAllowed, string? Email, bool IsActivated, DateTime? ActivatedUtc, bool PasswordSet, DateTime? PasswordChangedUtc, int FailedLoginCount, DateTime? LockedUntilUtc, byte[] RowVersion);
public sealed record UserSecurityAction(string Action, string? RowVersion = null, int[]? SessionIds = null, string? Email = null);
public sealed record PasswordResetIssue(int Id, int UserId, string RecipientEmail);
