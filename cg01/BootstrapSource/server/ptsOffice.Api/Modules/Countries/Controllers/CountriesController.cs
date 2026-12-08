using System.Text.Json;
using Microsoft.AspNetCore.Mvc;

namespace ptsOffice.Api.Modules.Countries;
[ApiController]
[Route("api/countries")]
public sealed class CountriesController(ICountryService service, IUtilLog? appLog = null) : ControllerBase
{
    [HttpGet("{id:int}")]
    public async Task<IActionResult> Get(int id, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(CountriesController), nameof(Get));
        try
        {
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
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(CountriesController), nameof(Create));
        try
        {
            var command = CountryHttpRequestReader.Create(input);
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
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(CountriesController), nameof(Patch));
        try
        {
            return MethodLogScope.Result<IActionResult>(_methodLog, await service.PatchAsync(id, CountryHttpRequestReader.Patch(input), ct) is { } value ? Ok(value) : Missing());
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
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(CountriesController), nameof(Delete));
        try
        {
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

    private NotFoundObjectResult Missing() => NotFound(new { error = "Country not found", code = "NOT_FOUND" });
}
