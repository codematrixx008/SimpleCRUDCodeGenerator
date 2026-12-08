namespace ptsOffice.Api.Modules.Roles;

public sealed record RoleDto(int Id, string Code, string Name, bool IsActive, string? Description, DateTime CreatedUtc, byte[] RowVersion);
public sealed record RoleWrite(string Code, string Name, bool IsActive, string? Description);
