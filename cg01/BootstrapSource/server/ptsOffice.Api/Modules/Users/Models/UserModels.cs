namespace ptsOffice.Api.Modules.Users;

public sealed record CreateUserRequest(string? UserCode, string? DisplayName, string? Email, bool IsActive = true);
public sealed record UserDto(int Id, string UserCode, string DisplayName, string? Email, bool IsActive, DateTime? ActivatedUtc, DateTime CreatedUtc);
