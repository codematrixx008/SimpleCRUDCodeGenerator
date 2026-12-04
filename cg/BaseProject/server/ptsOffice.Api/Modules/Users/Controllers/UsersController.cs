using Microsoft.AspNetCore.Mvc;
using ptsOffice.Api.Infrastructure.UserContext;
namespace ptsOffice.Api.Modules.Users;
[ApiController]
[Route("api/users")]
public sealed class UsersController(UserService service, UserManagementAccess access, IUtilLog? appLog = null) : ControllerBase
{
    [HttpGet("access")]
    public object Access()
    {
        using var trace = appLog?.Track(nameof(UsersController), nameof(Access));
        return new
        {
            allowed = access.CanManage(User),
            canWrite = access.CanWrite(User)
        };
    }
    [HttpPost]
    public async Task<IActionResult> Create(CreateUserRequest input, CancellationToken ct)
    {
        await using var trace = appLog is null ? null : await appLog.TrackAsync(nameof(UsersController), nameof(Create));
        try
        {
            access.RequireOperatorWrite(User);
            var saved = await service.CreateAsync(input, LocalizedAccount.UserId(User), ct);
            return CreatedAtAction(nameof(Get), new { id = saved.Id }, saved);
        }
        catch (Exception ex) { trace?.Failed(ex); throw; }
    }

    [HttpGet("{id:int}")]
    public async Task<IActionResult> Get(int id, CancellationToken ct)
    {
        await using var trace = appLog is null ? null : await appLog.TrackAsync(nameof(UsersController), nameof(Get));
        try
        {
            access.Require(User);
            Response.Headers.CacheControl = "no-store";
            return await service.GetAsync(id, ct) is { } row ? Ok(row) : NotFound(new
            {
                error = "User not found",
                code = "NOT_FOUND"
            });
        }
        catch (Exception ex) { trace?.Failed(ex); throw; }
    }
}
