using System.Text.Json;
using Microsoft.AspNetCore.Mvc;

namespace ptsOffice.Api.Modules.Departments;

/// <summary>Thin HTTP adapter. Existing routes, responses, and method logging stay intact.</summary>
[ApiController]
[Route("api/departments")]
public sealed class DepartmentsController(
    IDepartmentService service,
    IUtilLog? appLog = null) : ControllerBase
{
    [HttpGet("{id:int}")]
    public async Task<IActionResult> Get(int id, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(DepartmentsController), nameof(Get));
        try
        {
            return MethodLogScope.Result<IActionResult>(_methodLog,
                await service.GetAsync(id, ct) is { } value ? Ok(value) : Missing());
        }
        catch (Exception error) { _methodLog?.Failed(error); throw; }
    }

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] JsonElement input, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(DepartmentsController), nameof(Create));
        try
        {
            // Compatibility boundary: old field/casing/duplicate rules are not
            // lost to the default typed MVC input formatter.
            var command = DepartmentHttpRequestReader.Create(input);
            var saved = await service.CreateAsync(command, ct);
            return MethodLogScope.Result<IActionResult>(_methodLog,
                CreatedAtAction(nameof(Get), new { id = saved.Id }, saved));
        }
        catch (Exception error) { _methodLog?.Failed(error); throw; }
    }

    [HttpPatch("{id:int}")]
    public async Task<IActionResult> Patch(int id, [FromBody] JsonElement input, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(DepartmentsController), nameof(Patch));
        try
        {
            var command = DepartmentHttpRequestReader.Patch(input);
            return MethodLogScope.Result<IActionResult>(_methodLog,
                await service.PatchAsync(id, command, ct) is { } value ? Ok(value) : Missing());
        }
        catch (Exception error) { _methodLog?.Failed(error); throw; }
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(DepartmentsController), nameof(Delete));
        try
        {
            return MethodLogScope.Result<IActionResult>(_methodLog,
                await service.DeleteAsync(id, ct) ? Ok(new { ok = true }) : Missing());
        }
        catch (Exception error) { _methodLog?.Failed(error); throw; }
    }

    private NotFoundObjectResult Missing() => NotFound(new { error = "Department not found", code = "NOT_FOUND" });
}
