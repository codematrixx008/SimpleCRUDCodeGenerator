namespace ptsOffice.Api.Modules.Users;

public sealed record AssignUserRoleCommand(int UserId, int RoleId, int ActorUserId);
public sealed record RemoveUserRolesCommand(int UserId, int[] AssignmentIds, int ActorUserId);

public interface IUserRoleService
{
    Task<UserRoleDto> AssignAsync(AssignUserRoleCommand command, CancellationToken ct);
    Task<int> RemoveAsync(RemoveUserRolesCommand command, CancellationToken ct);
}
