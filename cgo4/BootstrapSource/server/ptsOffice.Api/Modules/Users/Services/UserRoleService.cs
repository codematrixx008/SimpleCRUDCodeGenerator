namespace ptsOffice.Api.Modules.Users;

/// <summary>Typed role assignment use cases; role status, ownership and audit stay atomic in Data.</summary>
public sealed class UserRoleService(IUserRoleRepository writes, IUtilLog? appLog = null) : IUserRoleService
{
    public async Task<UserRoleDto> AssignAsync(AssignUserRoleCommand command, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(UserRoleService), nameof(AssignAsync));
        try
        {
            ArgumentNullException.ThrowIfNull(command);
            return MethodLogScope.Result<UserRoleDto>(scope,
                await writes.Assign(command.UserId, command.RoleId, command.ActorUserId, ct));
        }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    public async Task<int> RemoveAsync(RemoveUserRolesCommand command, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(UserRoleService), nameof(RemoveAsync));
        try
        {
            ArgumentNullException.ThrowIfNull(command);
            return MethodLogScope.Result<int>(scope,
                await writes.Remove(command.UserId, command.AssignmentIds, command.ActorUserId, ct));
        }
        catch (Exception error) { scope?.Failed(error); throw; }
    }
}
