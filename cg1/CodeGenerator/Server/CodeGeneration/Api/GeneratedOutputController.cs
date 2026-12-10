using System.Net;
using System.Text.Json;
using CodeGenerator.Api.CodeGeneration.Contracts;
using CodeGenerator.Api.CodeGeneration.Output;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;

namespace CodeGenerator.Api.CodeGeneration.Api;

// Same local Development boundary as generation, but no metadata write enablement required.
public sealed class GeneratedOutputLocalReadFilter(IWebHostEnvironment environment, IConfiguration configuration) : IAsyncActionFilter
{
    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        var request = context.HttpContext.Request;
        var ip = context.HttpContext.Connection.RemoteIpAddress;
        var origin = request.Headers["Origin"].ToString();
        var origins = configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];
        if (!environment.IsDevelopment() || ip is null || !IPAddress.IsLoopback(ip.IsIPv4MappedToIPv6 ? ip.MapToIPv4() : ip) ||
            (origin.Length > 0 && !origins.Contains(origin, StringComparer.OrdinalIgnoreCase) && origin != $"{request.Scheme}://{request.Host}"))
        { context.Result = new StatusCodeResult(403); return; }
        context.HttpContext.Response.Headers["Cache-Control"] = "no-store";
        await next();
    }
}

[ApiController]
[Route("api/generation/output")]
[ServiceFilter(typeof(GeneratedOutputLocalReadFilter))]
public sealed class GeneratedOutputController(GeneratedOutputReader reader) : ControllerBase
{
    [HttpGet("latest")]
    public Task<IActionResult> Latest([FromQuery] int pageId, CancellationToken ct) => Execute(async () =>
        Ok(new { run = await reader.LatestAsync(pageId, ct) }));

    [HttpGet("{runId}/tree")]
    public Task<IActionResult> Tree(string runId, CancellationToken ct) => Execute(async () => Ok(await reader.TreeAsync(runId, ct)));

    [HttpGet("{runId}/file")]
    public Task<IActionResult> FileContent(string runId, [FromQuery] string path, CancellationToken ct) => Execute(async () => Ok(await reader.FileAsync(runId, path, ct)));

    private async Task<IActionResult> Execute(Func<Task<IActionResult>> operation)
    {
        try { return await operation(); }
        catch (ArgumentException) { return BadRequest(new { message = "Invalid generated run or file path." }); }
        catch (FileNotFoundException) { return NotFound(new { message = "Generated file or run is no longer available." }); }
        catch (DirectoryNotFoundException) { return NotFound(new { message = "Generated run is no longer available." }); }
        catch (InvalidDataException) { return Conflict(new { message = "Generated output is invalid or changed on disk. Generate again." }); }
        catch (JsonException) { return Conflict(new { message = "Generated manifest is invalid. Generate again." }); }
        catch (UnauthorizedAccessException) { return StatusCode(403, new { message = "Generated output cannot be read. Check local folder permissions." }); }
        catch (IOException) { return Conflict(new { message = "Generated output could not be read. Refresh or generate again." }); }
    }
}
