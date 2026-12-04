namespace ptsOffice.Api.Modules.Users;
public sealed record UserRoleDto(int Id, int UserId, int RoleId, int AssignedByUserId, DateTime AssignedUtc);
