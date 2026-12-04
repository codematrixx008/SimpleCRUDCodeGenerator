using System.Diagnostics;

namespace ptsOffice.Api.Infrastructure.Http;

public sealed class ApiRequestLoggingMiddleware(RequestDelegate next)
{
    public async Task InvokeAsync(HttpContext context, IUtilLog log, Microsoft.Extensions.Options.IOptions<UtilLogOptions> options)
    {
        // Server-created identifier; never trust a caller-supplied diagnostic identity.
        context.Response.OnStarting(() =>
        {
            context.Response.Headers["X-Request-ID"] = LogSafety.Text(context.TraceIdentifier, 128);
            return Task.CompletedTask;
        });
        LogRequestContext.Capture(context);
        var started = Stopwatch.GetTimestamp();
        var completed = false;
        var serverFailure = false;
        try { await next(context); completed = true; }
        catch (Exception exception)
        {
            serverFailure = !(context.RequestAborted.IsCancellationRequested && exception is OperationCanceledException or IOException);
            // Do not rethrow a partially streamed failure to another raw exception logger.
            // Abort the incomplete response; never pretend that a partial download succeeded.
            if (context.Response.HasStarted)
            {
                if (serverFailure) await log.WriteFailureAsync(nameof(ApiRequestLoggingMiddleware), nameof(InvokeAsync), exception, context.Response.StatusCode, "Response failed after headers were sent.");
                context.Abort();
                return;
            }
            throw;
        }
        finally
        {
            // Routine anonymous probes (including expected readiness 503s) must not
            // cause SQL log writes during an outage. Unexpected exceptions still reach
            // the existing exception handler; every response retains its request ID.
            var routineProbe = HttpMethods.IsGet(context.Request.Method) &&
                (context.Request.Path.Equals(new PathString("/api/health")) ||
                 context.Request.Path.Equals(new PathString("/api/ready")));
            if (options.Value.EnableApiRequestLogging && context.Request.Path.StartsWithSegments("/api") &&
                !routineProbe)
            {
                var cancelled = context.RequestAborted.IsCancellationRequested && !serverFailure;
                var status = cancelled ? 499 : !completed && !context.Response.HasStarted ? 500 : context.Response.StatusCode;
                var error = serverFailure || status >= 500;
                var original = LogRequestContext.Capture(context);
                await log.WriteEventAsync(new ApplicationLog
                {
                    EventKind = "ApiRequest", LogType = error ? "Error" : status >= 400 ? "Warning" : "Information",
                    Severity = error ? "High" : status >= 400 ? "Medium" : "Low",
                    Module = context.Items.ContainsKey("ApplicationLogViewerRead") ? "ApplicationLogs" : original.Module,
                    Source = nameof(ApiRequestLoggingMiddleware), Message = "API request completed.",
                    DurationMs = Stopwatch.GetElapsedTime(started).TotalMilliseconds,
                    HttpMethod = context.Request.Method, Route = original.Route ?? "/api/[unmatched]",
                    StatusCode = status, Outcome = cancelled ? "Cancelled" : completed && status < 400 ? "Succeeded" : "Failed"
                });
            }
        }
    }
}
