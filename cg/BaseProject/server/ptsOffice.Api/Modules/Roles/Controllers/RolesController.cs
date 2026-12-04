using System.Text.Json;
using Microsoft.AspNetCore.Mvc;

namespace ptsOffice.Api.Modules.Roles;
[ApiController]
[Route("api/roles")]
public sealed class RolesController(IRoleService service, ptsOffice.Api.Modules.Users.UserManagementAccess access, IUtilLog? appLog = null) : ControllerBase
{
    [HttpGet("{id:int}")]
    public async Task<IActionResult> Get(int id, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(RolesController), nameof(Get));
        try
        {
            access.Require(User);
            return MethodLogScope.Result<IActionResult>(_methodLog, await service.GetAsync(id, ct) is { } value ? Ok(value) : Missing());
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] JsonElement input, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(RolesController), nameof(Create));
        try
        {
            access.RequireOperatorWrite(User);
            var command = RoleHttpRequestReader.Create(input);
            var saved = await service.CreateAsync(command, ct);
            return MethodLogScope.Result<IActionResult>(_methodLog, CreatedAtAction(nameof(Get), new
            {
                id = saved!.Id
            }, saved));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    [HttpPatch("{id:int}")]
    public async Task<IActionResult> Patch(int id, [FromBody] JsonElement input, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(RolesController), nameof(Patch));
        try
        {
            access.RequireOperatorWrite(User);
            return MethodLogScope.Result<IActionResult>(_methodLog, await service.PatchAsync(id, RoleHttpRequestReader.Patch(input), ct) is { } value ? Ok(value) : Missing());
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(RolesController), nameof(Delete));
        try
        {
            access.RequireOperatorWrite(User);
            return MethodLogScope.Result<IActionResult>(_methodLog, await service.DeleteAsync(id, ct) ? Ok(new
            {
                ok = true
            }) : Missing());
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    private NotFoundObjectResult Missing() => NotFound(new { error = "Role not found", code = "NOT_FOUND" });
}
