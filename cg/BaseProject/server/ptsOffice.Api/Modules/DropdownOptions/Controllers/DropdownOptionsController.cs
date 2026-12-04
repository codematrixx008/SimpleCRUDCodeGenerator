using System.Text.Json;
using Microsoft.AspNetCore.Mvc;

namespace ptsOffice.Api.Modules.DropdownOptions;

[ApiController]
[Route("api/dropdown-options")]
public sealed class DropdownOptionsController(DropdownOptionsQueryService service, IUtilLog? appLog = null) : ControllerBase
{
    [HttpPost("query")]
    [RequestSizeLimit(262144)]
    public async Task<OptionBatchResult> Query([FromBody] JsonElement input, CancellationToken ct)
    {
        Response.Headers.CacheControl = "no-store";
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(DropdownOptionsController), nameof(Query));
        try { return MethodLogScope.Result<OptionBatchResult>(scope, await service.QueryAsync(DropdownOptionsHttpRequestReader.Read(input), User, ct)); }
        catch (Exception error) { scope?.Failed(error); throw; }
    }
}
