using System.Net;
using CodeGenerator.Api.Repositories;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.Data.SqlClient;

namespace CodeGenerator.Api.Services;

// This local developer workspace has no authentication subsystem yet.
// Do not enable remote writes until an authenticated authorization policy exists.
public sealed class MetadataWriteFilter(IWebHostEnvironment environment, IConfiguration configuration) : IAsyncActionFilter
{
    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        var ip = context.HttpContext.Connection.RemoteIpAddress;
        if (!environment.IsDevelopment() || !configuration.GetValue<bool>("Metadata:EnableLocalWrites") ||
            ip is null || !IPAddress.IsLoopback(ip.IsIPv4MappedToIPv6 ? ip.MapToIPv4() : ip))
        {
            context.Result = new ObjectResult(new ProblemDetails { Title = "Metadata writes are restricted to the local development workspace.", Status = 403 }) { StatusCode = 403 };
            return;
        }
        // Reject browser requests from unconfigured origins, even if they reach the API directly.
        var origin = context.HttpContext.Request.Headers["Origin"].ToString();
        var origins = configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];
        if (origin.Length > 0 && !origins.Contains(origin, StringComparer.OrdinalIgnoreCase) &&
            origin != $"{context.HttpContext.Request.Scheme}://{context.HttpContext.Request.Host}")
        {
            context.Result = new StatusCodeResult(403);
            return;
        }
        var result = await next();
        var (status, title) = result.Exception switch
        {
            MetadataValidationException ex => (400, ex.Message),
            MetadataConflictException ex => (409, ex.Message),
            SqlException ex when ex.Number == 1205 => (409, "A concurrent metadata update occurred. Reload and try again."),
            SqlException ex when ex.Number is 2601 or 2627 => (409, "The table or column is already registered."),
            SqlException ex when ex.Number == 51010 => (400, ex.Message),
            SqlException ex when ex.Number is 547 or 515 or 2628 => (400, "The metadata violates a database constraint."),
            _ => (0, string.Empty)
        };
        if (status == 0) return;
        result.ExceptionHandled = true;
        result.Result = new ObjectResult(new ProblemDetails { Title = title, Status = status }) { StatusCode = status };
    }
}
