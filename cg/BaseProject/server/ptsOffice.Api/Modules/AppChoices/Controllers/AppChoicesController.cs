using Microsoft.AspNetCore.Mvc;

namespace ptsOffice.Api.Modules.AppChoices;
[ApiController]
[Route("api/app-choices")]
public sealed class AppChoicesController(IAppChoiceService service, IUtilLog? appLog = null) : ControllerBase
{
    [HttpGet]
    public async Task<object> List(int? groupId, string? search, int page = 0, int pageSize = 25, CancellationToken ct = default)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AppChoicesController), nameof(List));
        try
        {
            if (Request?.Query.ContainsKey("groupKey") == true)
                throw new ptsOffice.Api.Infrastructure.Http.ApiProblem(400, "Use numeric groupId instead of groupKey.");
            return MethodLogScope.Result<object>(_methodLog, await (service.ListAsync(groupId, search, page, pageSize, ct)));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    [HttpGet("options")]
    public async Task<AppChoiceOptionsResult> Options([FromQuery] int groupId, [FromQuery] string? currentValue = null, [FromQuery] string valueMode = "name", CancellationToken ct = default)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AppChoicesController), nameof(Options));
        try
        {
            return MethodLogScope.Result<AppChoiceOptionsResult>(_methodLog, await (service.OptionsAsync(new AppChoiceOptionsRequest(groupId, currentValue, valueMode), ct)));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    [HttpGet("usage")]
    public async Task<object> Usage([FromQuery] int? groupId, [FromQuery] string? name, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AppChoicesController), nameof(Usage));
        try
        {
            return MethodLogScope.Result<object>(_methodLog, await (service.UsageAsync(groupId, name, ct)));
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
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AppChoicesController), nameof(Get));
        try
        {
            var choice = await service.GetAsync(id, ct);
            return MethodLogScope.Result<IActionResult>(_methodLog, choice is null ? NotFound(new
            {
                error = "Choice not found"
            }) : Ok(choice));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] AppChoiceWrite input, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AppChoicesController), nameof(Create));
        try
        {
            var saved = await service.CreateAsync(CreateAppChoiceCommand.From(input), ct);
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
    public async Task<IActionResult> Patch(int id, [FromBody] AppChoiceWrite input, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AppChoicesController), nameof(Patch));
        try
        {
            var saved = await service.PatchAsync(id, PatchAppChoiceCommand.From(input), ct);
            return MethodLogScope.Result<IActionResult>(_methodLog, saved is null ? NotFound(new
            {
                error = "Choice not found"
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
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AppChoicesController), nameof(Delete));
        try
        {
            var deleted = await service.DeleteAsync(id, ct);
            return MethodLogScope.Result<IActionResult>(_methodLog, deleted ? Ok(new
            {
                ok = true
            }) : NotFound(new
            {
                error = "Choice not found"
            }));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }
}
