using System.Net;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Projects;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;

namespace CodeGenerator.Api.Services;

public sealed class WorkspaceAccessFilter(IWebHostEnvironment environment, IConfiguration configuration, ILogger<WorkspaceAccessFilter> logger) : IAsyncActionFilter
{
    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        var http = context.HttpContext;
        var ip = http.Connection.RemoteIpAddress;
        var origin = http.Request.Headers.Origin.ToString();
        var origins = configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];
        if (!environment.IsDevelopment() || !configuration.GetValue<bool>("Workspaces:EnableFilesystem") ||
            ip is null || !IPAddress.IsLoopback(ip.IsIPv4MappedToIPv6 ? ip.MapToIPv4() : ip) ||
            (origin.Length > 0 && !origins.Contains(origin, StringComparer.OrdinalIgnoreCase) &&
                origin != $"{http.Request.Scheme}://{http.Request.Host}"))
        {
            context.Result = new ObjectResult(new { code = "WORKSPACE_ACCESS", message = "Enable workspace filesystem access for a local development host and approved origin." }) { StatusCode = 403 };
            return;
        }
        var result = await next();
        var error = result.Exception switch
        {
            WorkspaceException ex => (ex.Status, ex.Code, ex.Message),
            GenerationException ex => (ex.Code is "STALE_PLAN" or "STALE_REVISION" ? 409 : 422, ex.Code, ex.Message),
            UnauthorizedAccessException ex => (403, "WORKSPACE_ACCESS", "Filesystem permission denied: " + ex.Message),
            IOException ex => (422, "WORKSPACE_IO", "Filesystem operation failed: " + ex.Message + " Inspect transaction history before retrying."),
            _ => (0, "", "")
        };
        if (error.Item1 == 0) return;
        if (result.Exception is IOException or UnauthorizedAccessException)
            logger.LogWarning(result.Exception, "Local workspace filesystem operation failed: {Path}", http.Request.Path);
        result.ExceptionHandled = true;
        result.Result = new ObjectResult(new { code = error.Item2, message = error.Item3 }) { StatusCode = error.Item1 };
    }
}
