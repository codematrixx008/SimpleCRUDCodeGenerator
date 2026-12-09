using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.Extensions.Options;

namespace ptsOffice.Api.Modules.Diagnostics;
public sealed record ClientErrorInput(string? Message, string? Stack, string? ComponentStack);
[ApiController]
[Route("api/diagnostics/client-errors")]
[EnableRateLimiting("ClientDiagnostics")]
public sealed class ClientErrorsController(IUtilLog log, IOptions<UtilLogOptions> options) : ControllerBase
{
    [HttpPost]
    [RequestSizeLimit(16384)]
    public async Task<IActionResult> Report(ClientErrorInput input)
    {
        await using var scope = await log.TrackAsync(nameof(ClientErrorsController), nameof(Report));
        if (!options.Value.EnableClientErrorReporting)
            return MethodLogScope.Result<IActionResult>(scope, NotFound());
        // Auth and antiforgery run before this action. Actor/reference come from the server.
        await log.WriteEventAsync(new ApplicationLog { LogType = "Error", Severity = "High", EventKind = "FrontendError", Source = "React.Uncaught", Message = LogSafety.Text(input.Message, 1000), Exception = LogSafety.Text(input.Stack, 4000), OtherInfo = LogSafety.Context(new { componentStack = LogSafety.Text(input.ComponentStack, 2000) }, 4096) });
        return Accepted(new
        {
            traceId = HttpContext.TraceIdentifier
        });
    }
}
