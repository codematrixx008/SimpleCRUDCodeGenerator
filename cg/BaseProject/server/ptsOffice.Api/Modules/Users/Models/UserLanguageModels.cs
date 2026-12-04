namespace ptsOffice.Api.Modules.Users;

public sealed record UserLanguageSelection(bool IsActive, int UserId, string? Language);
public sealed record UserLanguageUpdate(bool IsActive, string? Language);
