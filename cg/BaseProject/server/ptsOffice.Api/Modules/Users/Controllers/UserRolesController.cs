using System.Text.Json;
using Microsoft.AspNetCore.Mvc;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Infrastructure.UserContext;
namespace ptsOffice.Api.Modules.Users;
[ApiController]
[Route("api/users/{userId:int}/roles")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class UserRolesController(IUserRoleService service, UserManagementAccess access, IUtilLog? appLog = null) : ControllerBase
{
    [HttpPost]
    public async Task<IActionResult> Assign(int userId, JsonElement input, CancellationToken ct)
    {
        await using var trace = appLog is null ? null : await appLog.TrackAsync(nameof(UserRolesController), nameof(Assign));
        try
        {
            access.RequireOperatorWrite(User);
            var roleId = UserRoleWriteParser.ParseRoleId(input);
            return StatusCode(201, await service.AssignAsync(new AssignUserRoleCommand(userId, roleId, LocalizedAccount.UserId(User)), ct));
        }
        catch (Exception e) { trace?.Failed(e); throw; }
    }
    [HttpPost("remove")]
    public async Task<IActionResult> Remove(int userId, JsonElement input, CancellationToken ct)
    {
        await using var trace = appLog is null ? null : await appLog.TrackAsync(nameof(UserRolesController), nameof(Remove));
        try
        {
            access.RequireOperatorWrite(User);
            var ids = UserRoleWriteParser.ParseAssignmentIds(input);
            return Ok(new
            {
                removed = await service.RemoveAsync(new RemoveUserRolesCommand(userId, ids, LocalizedAccount.UserId(User)), ct)
            });
        }
        catch (Exception e) { trace?.Failed(e); throw; }
    }
}
