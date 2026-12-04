using System.Diagnostics;
using System.Text.Json;
using System.Runtime.CompilerServices;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Options;
using ptsOffice.Api.Configuration;

namespace ptsOffice.Api.Services.Logging;

public sealed class UtilLog(IApplicationLogWriter database, IFallbackFileLogWriter file,
    IHttpContextAccessor http, IOptions<UtilLogOptions> options, ApplicationIdentity identity) : IUtilLog
{
    private long nextDatabaseAttempt;
    private readonly ExceptionOrigins standaloneOrigins = new();
    private readonly ConditionalWeakTable<HttpContext, RequestTracking> requestOrigins = new();
    private sealed record OperationTracking(string Reference, ExceptionOrigins Origins);
    private sealed class RequestTracking
    {
        private string? reference;
        private ExceptionOrigins origins = new();
        internal ExceptionOrigins For(string requestId)
        {
            lock (this)
            {
                if (reference != requestId) { reference = requestId; origins = new ExceptionOrigins(); }
                return origins;
            }
        }
    }
    private readonly AsyncLocal<OperationTracking?> operationReference = new();
    private ExceptionOrigins Origins => http.HttpContext is { } request
        ? requestOrigins.GetValue(request, static _ => new RequestTracking()).For(request.TraceIdentifier)
        : operationReference.Value?.Origins ?? standaloneOrigins;
    public IDisposable BeginOperation()
    {
        var previous = operationReference.Value;
        operationReference.Value = new OperationTracking(Guid.NewGuid().ToString("N"), new ExceptionOrigins());
        return new OperationScope(() => operationReference.Value = previous);
    }
    internal bool RequestCancelled => http.HttpContext?.RequestAborted.IsCancellationRequested == true;
    public bool IsEnabled(ELogType type) => type >= options.Value.MinimumLogLevel;
    private bool Tracking => options.Value.EnableMethodTracking && IsEnabled(ELogType.Debug);
    private ApplicationLog Build(ELogType type, string cls, string method, string message, Exception? exception, ESeverity severity, object?[] context, string kind = "ApplicationEvent")
        => Enrich(new ApplicationLog { LogType = type.ToString(), Severity = severity.ToString(), EventKind = exception is null ? kind : "Exception",
            Source = cls + "." + method, Message = message, Exception = exception?.ToString(),
            Module = LogRequestContext.ModuleFromClass(cls),
            OtherInfo = LogSafety.Parameters(context, options.Value.MaxContextCharacters) });

    private ApplicationLog Enrich(ApplicationLog entry)
    {
        var request = http.HttpContext;
        var route = request is null ? null : LogRequestContext.Capture(request);
        int? user = int.TryParse(request?.User.FindFirst("pts_user_id")?.Value, out var id) && id > 0 ? id : null;
        return entry with
        {
            Application = identity.Code,
            Source = LogSafety.Text(entry.Source, 256), Message = LogSafety.Text(entry.Message),
            Exception = entry.Exception is null ? null : LogSafety.Text(entry.Exception, options.Value.MaxExceptionCharacters),
            RequestId = request is null ? entry.RequestId ?? operationReference.Value?.Reference : LogSafety.Text(request.TraceIdentifier, 128),
            UserId = user ?? entry.UserId,
            Module = SafeOptional(request?.Items.ContainsKey("ApplicationLogViewerRead") == true ? "ApplicationLogs" : entry.Module ?? route?.Module, 128),
            HttpMethod = SafeOptional(entry.HttpMethod ?? request?.Request.Method, 16),
            Route = SafeOptional(entry.Route ?? route?.Route ?? (request?.Request.Path.StartsWithSegments("/api") == true ? "/api/[unmatched]" : null), 256),
            OtherInfo = entry.OtherInfo is null ? null : LogSafety.Context(System.Text.Json.JsonSerializer.Deserialize<object>(entry.OtherInfo), options.Value.MaxContextCharacters)
        };
    }
    private static string? SafeOptional(string? value, int limit) => value is null ? null : LogSafety.Text(value, limit);

    internal void CaptureFailure(Exception exception, string cls, string method, object?[] context)
    {
        // A scope must never replace the business exception, even when diagnostics fail.
        try { Origins.Capture(exception, cls, method, LogSafety.Parameters(context, options.Value.MaxContextCharacters)); }
        catch { }
    }

    private ApplicationLog BuildFailure(ELogType type, string cls, string method, string? message, Exception exception,
        ESeverity severity, FailureOrigin? captured, int? status, object?[] context)
    {
        var origin = captured ?? ExceptionOrigins.FromStack(exception);
        var originClass = origin?.ClassName ?? cls;
        var originMethod = origin?.MethodName ?? method;
        var request = http.HttpContext;
        var module = request is null ? LogRequestContext.ModuleFromClass(originClass) :
            LogRequestContext.Capture(request).Module ?? LogRequestContext.ModuleFromClass(originClass);
        var sql = exception as SqlException ?? FindSqlException(exception);
        var technical = new Dictionary<string, object?>
        {
            ["Operation"] = originMethod,
            ["ExceptionType"] = exception.GetType().FullName,
            ["HandledBy"] = cls + "." + method
        };
        if (sql is not null) technical["SqlErrorNumber"] = sql.Number;
        if (origin?.Context is { } failureContext) technical["FailureContext"] = JsonSerializer.Deserialize<JsonElement>(failureContext);
        if (LogSafety.Parameters(context, options.Value.MaxContextCharacters) is { } explicitContext)
            technical["ExplicitContext"] = JsonSerializer.Deserialize<JsonElement>(explicitContext);
        var otherInfo = LogSafety.Context(technical, options.Value.MaxContextCharacters);
        if (otherInfo?.Contains("\"contextOmitted\":\"size limit\"") == true && (technical.ContainsKey("FailureContext") || technical.ContainsKey("ExplicitContext")))
        {
            technical.Remove("FailureContext");
            technical.Remove("ExplicitContext");
            technical["ContextOmitted"] = "size limit";
            otherInfo = LogSafety.Context(technical, options.Value.MaxContextCharacters);
        }
        return Enrich(new ApplicationLog
        {
            EventKind = "Exception", LogType = type.ToString(), Severity = severity.ToString(),
            Source = originClass + "." + originMethod, Module = module,
            Message = message ?? (module is null ? $"{originClass}.{originMethod} failed." : $"{module} {originMethod.ToLowerInvariant()} operation failed."),
            Exception = type >= ELogType.Error ? exception.ToString() : null,
            OtherInfo = otherInfo, Outcome = "Failed", StatusCode = status
        });
    }

    private static SqlException? FindSqlException(Exception exception)
    {
        for (var current = exception.InnerException; current is not null; current = current.InnerException)
            if (current is SqlException sql) return sql;
        return null;
    }

    public Task WriteFailureAsync(string className, string methodName, Exception exception, int statusCode, string? safeMessage = null)
    {
        var type = statusCode >= 500 || http.HttpContext?.Response.HasStarted == true ? ELogType.Error : ELogType.Warning;
        if (!IsEnabled(type) || !Origins.Claim(exception, out var origin)) return Task.CompletedTask;
        return WriteAsync(() => BuildFailure(type, className, methodName, safeMessage, exception,
            type == ELogType.Error ? ESeverity.High : ESeverity.Medium, origin, statusCode, []));
    }

    private void Write(Func<ApplicationLog> build)
    {
        ApplicationLog? entry = null;
        try
        {
            entry = build();
            if (DateTime.UtcNow.Ticks < Interlocked.Read(ref nextDatabaseAttempt)) { file.Write(entry, "Database logging retry is cooling down."); return; }
            try { database.Write(entry); }
            catch (Exception ex)
            {
                Interlocked.Exchange(ref nextDatabaseAttempt, DateTime.UtcNow.AddSeconds(options.Value.DatabaseRetryDelaySeconds).Ticks);
                file.Write(entry, ex.GetType().Name); // no credentials/raw provider text in fallback diagnostics
            }
        }
        catch
        {
            try { file.Write(entry ?? new ApplicationLog { Application = identity.Code, Message = "Log context could not be prepared.", EventKind = "LoggingFailure" }, "Logging preparation failed."); } catch { }
        }
    }
    private async Task WriteAsync(Func<ApplicationLog> build)
    {
        ApplicationLog? entry = null;
        try
        {
            entry = build();
            if (DateTime.UtcNow.Ticks < Interlocked.Read(ref nextDatabaseAttempt)) { await file.WriteAsync(entry, "Database logging retry is cooling down."); return; }
            try { await database.WriteAsync(entry); }
            catch (Exception ex)
            {
                Interlocked.Exchange(ref nextDatabaseAttempt, DateTime.UtcNow.AddSeconds(options.Value.DatabaseRetryDelaySeconds).Ticks);
                await file.WriteAsync(entry, ex.GetType().Name);
            }
        }
        catch
        {
            try { await file.WriteAsync(entry ?? new ApplicationLog { Application = identity.Code, Message = "Log context could not be prepared.", EventKind = "LoggingFailure" }, "Logging preparation failed."); } catch { }
        }
    }
    private void Log(ELogType type, string cls, string method, string message, Exception? ex, ESeverity severity, object?[] context)
    {
        if (!IsEnabled(type)) return;
        if (ex is null) Write(() => Build(type, cls, method, message, null, severity, context));
        else if (Origins.Claim(ex, out var origin)) Write(() => BuildFailure(type, cls, method, message, ex, severity, origin, null, context));
    }
    private Task LogAsync(ELogType type, string cls, string method, string message, Exception? ex, ESeverity severity, object?[] context)
    {
        if (!IsEnabled(type)) return Task.CompletedTask;
        if (ex is null) return WriteAsync(() => Build(type, cls, method, message, null, severity, context));
        return Origins.Claim(ex, out var origin)
            ? WriteAsync(() => BuildFailure(type, cls, method, message, ex, severity, origin, null, context)) : Task.CompletedTask;
    }

    public void DebugStart(string c, string m, params object?[] x) { if (Tracking) Write(() => Build(ELogType.Debug,c,m,"Method started.",null,ESeverity.Low,x,"MethodEntry")); }
    public void DebugEnd(string c, string m, params object?[] x) { if (Tracking) Write(() => Build(ELogType.Debug,c,m,"Method ended.",null,ESeverity.Low,x,"MethodExit")); }
    public void Debug(string c,string m,string message,ESeverity severity=ESeverity.Low,params object?[] x) => Log(ELogType.Debug,c,m,message,null,severity,x);
    public void Information(string c,string m,string message,ESeverity severity=ESeverity.Low,params object?[] x) => Log(ELogType.Information,c,m,message,null,severity,x);
    public void Warning(string c,string m,string message,ESeverity severity=ESeverity.Medium,params object?[] x) => Log(ELogType.Warning,c,m,message,null,severity,x);
    public void Error(string c,string m,string message,Exception? exception=null,ESeverity severity=ESeverity.High,params object?[] x) => Log(ELogType.Error,c,m,message,exception,severity,x);
    public void Critical(string c,string m,string message,Exception? exception=null,params object?[] x) => Log(ELogType.Critical,c,m,message,exception,ESeverity.Critical,x);
    public Task DebugStartAsync(string c,string m,params object?[] x) => Tracking ? WriteAsync(() => Build(ELogType.Debug,c,m,"Method started.",null,ESeverity.Low,x,"MethodEntry")) : Task.CompletedTask;
    public Task DebugEndAsync(string c,string m,params object?[] x) => Tracking ? WriteAsync(() => Build(ELogType.Debug,c,m,"Method ended.",null,ESeverity.Low,x,"MethodExit")) : Task.CompletedTask;
    public Task DebugAsync(string c,string m,string message,ESeverity severity=ESeverity.Low,params object?[] x) => LogAsync(ELogType.Debug,c,m,message,null,severity,x);
    public Task InformationAsync(string c,string m,string message,ESeverity severity=ESeverity.Low,params object?[] x) => LogAsync(ELogType.Information,c,m,message,null,severity,x);
    public Task WarningAsync(string c,string m,string message,ESeverity severity=ESeverity.Medium,params object?[] x) => LogAsync(ELogType.Warning,c,m,message,null,severity,x);
    public Task ErrorAsync(string c,string m,string message,Exception? exception=null,ESeverity severity=ESeverity.High,params object?[] x) => LogAsync(ELogType.Error,c,m,message,exception,severity,x);
    public Task CriticalAsync(string c,string m,string message,Exception? exception=null,params object?[] x) => LogAsync(ELogType.Critical,c,m,message,exception,ESeverity.Critical,x);
    public MethodLogScope Track(string c, string m, params object?[] context)
    {
        var scope = new MethodLogScope(this, c, m, Tracking);
        if (Tracking) DebugStart(c, m, context);
        return scope;
    }
    public async ValueTask<MethodLogScope> TrackAsync(string c, string m, params object?[] context)
    {
        var scope = new MethodLogScope(this, c, m, Tracking);
        if (Tracking) await DebugStartAsync(c, m, context);
        return scope;
    }
    private ApplicationLog ExitEvent(string c, string m, double duration, string outcome, string? context) => Enrich(new ApplicationLog
    {
        LogType = "Debug", Source = c + "." + m, Module = LogRequestContext.ModuleFromClass(c), EventKind = "MethodExit",
        Message = "Method ended.", DurationMs = duration, Outcome = outcome, OtherInfo = context
    });
    internal string? Context(object?[] context) => LogSafety.Parameters(context, options.Value.MaxContextCharacters);
    internal void Exit(string c, string m, double duration, string outcome, string? context) => Write(() => ExitEvent(c, m, duration, outcome, context));
    internal Task ExitAsync(string c, string m, double duration, string outcome, string? context) => WriteAsync(() => ExitEvent(c, m, duration, outcome, context));
    public Task WriteEventAsync(ApplicationLog entry)
    {
        if (!Enum.TryParse<ELogType>(entry.LogType, out var type) || !IsEnabled(type)) return Task.CompletedTask;
        return WriteAsync(() => Enrich(entry));
    }
}

internal sealed class OperationScope(Action restore) : IDisposable
{
    private int disposed;
    public void Dispose() { if (Interlocked.Exchange(ref disposed, 1) == 0) restore(); }
}

public sealed class MethodLogScope(UtilLog log, string className, string methodName, bool enabled) : IDisposable, IAsyncDisposable
{
    private readonly long started = Stopwatch.GetTimestamp();
    private string outcome = "Succeeded";
    private int disposed;
    private string? exitContext;
    public void SetExitContext(params object?[] context)
    {
        if (enabled) exitContext = log.Context(context);
    }
    public void Failed(Exception exception, params object?[] context)
    {
        outcome = exception is OperationCanceledException && log.RequestCancelled ? "Cancelled" : "Failed";
        log.CaptureFailure(exception, className, methodName, context);
    }
    public static T Result<T>(MethodLogScope? scope, T value)
    {
        if (scope is not null && (value is Microsoft.AspNetCore.Mvc.Infrastructure.IStatusCodeActionResult { StatusCode: >= 400 } || value is false))
            scope.outcome = "Failed";
        return value;
    }
    public void Dispose() { if(enabled && Interlocked.Exchange(ref disposed,1)==0) log.Exit(className,methodName,Stopwatch.GetElapsedTime(started).TotalMilliseconds,outcome,exitContext); }
    public ValueTask DisposeAsync() => enabled && Interlocked.Exchange(ref disposed,1)==0
        ? new ValueTask(log.ExitAsync(className,methodName,Stopwatch.GetElapsedTime(started).TotalMilliseconds,outcome,exitContext)) : ValueTask.CompletedTask;
}
