using Microsoft.AspNetCore.Mvc;

namespace ptsOffice.Api.Modules.AppChoicesGroups;
[ApiController]
[Route("api/app-choice-groups")]
public sealed class AppChoiceGroupsController(IAppChoiceGroupService service, IUtilLog? appLog = null) : ControllerBase
{
    [HttpGet]
    public async Task<object> List(string? search, int page = 0, int pageSize = 25, CancellationToken ct = default)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AppChoiceGroupsController), nameof(List));
        try
        {
            return MethodLogScope.Result<object>(_methodLog, await (service.ListAsync(search, page, pageSize, ct)));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    [HttpGet("all")]
    public async Task<IReadOnlyList<AppChoiceGroupDto>> All(CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AppChoiceGroupsController), nameof(All));
        try
        {
            return MethodLogScope.Result<IReadOnlyList<AppChoiceGroupDto>>(_methodLog, await (service.AllAsync(ct)));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    [HttpGet("by-key/{key}")]
    public async Task<IActionResult> ByKey(string key, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AppChoiceGroupsController), nameof(ByKey));
        try
        {
            var group = await service.ByKeyAsync(key, ct);
            return MethodLogScope.Result<IActionResult>(_methodLog, group is null ? NotFound(new
            {
                error = "Group not found"
            }) : Ok(group));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    [HttpGet("{id:int}")]
    public async Task<IActionResult> Get(int id, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AppChoiceGroupsController), nameof(Get));
        try
        {
            var group = await service.GetAsync(id, ct);
            return MethodLogScope.Result<IActionResult>(_methodLog, group is null ? NotFound(new
            {
                error = "Group not found"
            }) : Ok(group));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] AppChoiceGroupWrite input, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AppChoiceGroupsController), nameof(Create));
        try
        {
            var saved = await service.CreateAsync(CreateAppChoiceGroupCommand.From(input), ct);
            return MethodLogScope.Result<IActionResult>(_methodLog, CreatedAtAction(nameof(Get), new
            {
                id = saved.Id
            }, saved));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    [HttpPatch("{id:int}")]
    public async Task<IActionResult> Patch(int id, [FromBody] AppChoiceGroupWrite input, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AppChoiceGroupsController), nameof(Patch));
        try
        {
            var saved = await service.PatchAsync(id, PatchAppChoiceGroupCommand.From(input), ct);
            return MethodLogScope.Result<IActionResult>(_methodLog, saved is null ? NotFound(new
            {
                error = "Group not found"
            }) : Ok(saved));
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
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AppChoiceGroupsController), nameof(Delete));
        try
        {
            var deleted = await service.DeleteAsync(id, ct);
            return MethodLogScope.Result<IActionResult>(_methodLog, deleted ? Ok(new
            {
                ok = true
            }) : NotFound(new
            {
                error = "Group not found"
            }));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }
}
