using Microsoft.AspNetCore.Mvc;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Infrastructure.UserContext;
namespace ptsOffice.Api.Modules.Users;
[ApiController]
[Route("api/users/{id:int}/security")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class UserSecurityController(IUserSecurityService service, UserManagementAccess access, IUtilLog? appLog = null) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> Get(int id, CancellationToken ct)
    {
        await using var trace = appLog is null ? null : await appLog.TrackAsync(nameof(UserSecurityController), nameof(Get));
        try
        {
            access.Require(User);
            return await service.GetAsync(id, ct) is { } value ? Ok(value) : NotFound(new
            {
                error = "User not found",
                code = "NOT_FOUND"
            });
        }
        catch (Exception e) { trace?.Failed(e); throw; }
    }
    [HttpPost("actions")]
    public async Task<IActionResult> Apply(int id, UserSecurityAction input, CancellationToken ct)
    {
        await using var trace = appLog is null ? null : await appLog.TrackAsync(nameof(UserSecurityController), nameof(Apply));
        try
        {
            access.RequireOperatorWrite(User);
            var actor = LocalizedAccount.UserId(User);
            if (input.Action is "send-activation" or "send-password-reset")
            {
                if (!await service.Send(id, actor, input.Action, ct))
                    throw new ApiProblem(502, "Email delivery failed. Check the configured email profile and retry.");
                return Ok(new
                {
                    changed = 0,
                    delivered = true
                });
            }
            return Ok(new
            {
                changed = await service.ApplyAsync(id, actor, input, ct)
            });
        }
        catch (Exception e) { trace?.Failed(e); throw; }
    }
}
