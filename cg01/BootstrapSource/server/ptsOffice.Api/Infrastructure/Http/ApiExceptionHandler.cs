using Microsoft.AspNetCore.Diagnostics;
using Microsoft.Data.SqlClient;
using ptsOffice.Api.Shared.Application;

namespace ptsOffice.Api.Infrastructure.Http;

public sealed record ApiIssue(string Field, string Code, IReadOnlyDictionary<string, object>? Params = null);

public sealed class ApiProblem(int status, string message, object? errors = null, string? code = null, IReadOnlyList<ApiIssue>? issues = null) : Exception(message)
{
    public int Status { get; } = status;
    public object? Errors { get; } = errors;
    public string? Code { get; } = code;
    public IReadOnlyList<ApiIssue>? Issues { get; } = issues;
}

public sealed class ApiExceptionHandler(IUtilLog log) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(
        HttpContext context,
        Exception exception,
        CancellationToken cancellationToken)
    {
        if (context.RequestAborted.IsCancellationRequested && exception is OperationCanceledException)
        {
            // The caller is gone; don't write a JSON response to a cancelled connection.
            if (!context.Response.HasStarted) context.Response.StatusCode = 499;
            return true;
        }
        var gridRequest = context.Request.Path.StartsWithSegments("/api/grids");
        var gridOperation = gridRequest || context.Request.Path.StartsWithSegments("/api/exports");
        var statusCode = exception switch
        {
            ApiProblem problem => problem.Status,
            ApplicationFailure failure => failure.Kind switch
            {
                ApplicationFailureKind.BadRequest => 400,
                ApplicationFailureKind.Validation => 422,
                ApplicationFailureKind.Conflict => 409,
                ApplicationFailureKind.NotFound => 404,
                ApplicationFailureKind.Forbidden => 403,
                ApplicationFailureKind.DependencyUnavailable => 503,
                _ => 500
            },
            BadHttpRequestException { StatusCode: 413 } when context.Request.Path.StartsWithSegments("/api/notifications") ||
                context.Request.Path.Equals(new PathString("/api/diagnostics/client-errors")) => 413,
            SqlException sql when sql.Number is 2601 or 2627 => 422,
            SqlException sql when sql.Number == 547 => 409,
            SqlException sql when sql.Number is 51690 or 51812 or 51813 => 409,
            SqlException sql when sql.Number == 51236 => 422,
            SqlException sql when sql.Number is -2 or 2 or 53 or 258 or 1205 or 4060 => 503,
            SqlException sql when sql.Number is >= 51200 and <= 51399 => 400,
            SqlException { Number: 51741 } when gridOperation => 404,
            SqlException { Number: 51713 or 51740 } when gridOperation => 400,
            OperationCanceledException or TimeoutException => 503,
            _ => 500
        };

        // Recover the original endpoint even after ExceptionHandlerMiddleware clears routing.
        LogRequestContext.Capture(context);
        var apiProblem = exception as ApiProblem;
        var applicationFailure = exception as ApplicationFailure;
        var message = statusCode >= 500 ? "The operation could not be completed. Please try again later." :
            exception is SqlException { Number: 547 } ? "A required reference is missing or this record is still in use." :
            exception is SqlException { Number: 2601 or 2627 } ? "A record with the same unique value already exists." :
            exception is ApiProblem or ApplicationFailure ? exception.Message :
            exception is SqlException sqlBusiness && sqlBusiness.Number is >= 51200 and <= 51899
                ? LogSafety.Text(exception.Message) : "The request could not be completed.";

        await log.WriteFailureAsync(nameof(ApiExceptionHandler), nameof(TryHandleAsync), exception,
            statusCode, statusCode < 500 ? message : null);

        if (context.Response.HasStarted) return false;
        context.Response.StatusCode = statusCode;

        if (gridRequest)
        {
            // Dictionary keys preserve the GridId transport's exact casing.
            var gridError = new Dictionary<string, object?>
            {
                ["Code"] = statusCode >= 500 ? "GRID_QUERY_ERROR" : "INVALID_GRID_QUERY",
                ["Message"] = message,
                ["TraceId"] = context.TraceIdentifier
            };
            await context.Response.WriteAsJsonAsync(gridError, cancellationToken);
        }
        else
        {
            await context.Response.WriteAsJsonAsync(new
            {
                error = message,
                traceId = context.TraceIdentifier,
                errors = apiProblem?.Errors ?? applicationFailure?.Fields,
                code = apiProblem?.Code ?? applicationFailure?.Code ?? (exception is SqlException { Number: 2601 or 2627 } ? "CONFLICT" : statusCode switch
                {
                    404 => "NOT_FOUND",
                    409 => "CONFLICT",
                    413 => "REQUEST_TOO_LARGE",
                    422 => "VALIDATION_FAILED",
                    _ => "REQUEST_FAILED"
                }),
                issues = apiProblem?.Issues ?? applicationFailure?.Issues?.Select(issue =>
                    new ApiIssue(issue.Field, issue.Code, issue.Parameters)).ToArray()
            }, cancellationToken);
        }

        return true;
    }
}
