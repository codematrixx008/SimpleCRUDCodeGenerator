namespace ptsOffice.Api.Services.Logging;

public interface IUtilLog
{
    bool IsEnabled(ELogType type);
    IDisposable BeginOperation();
    void DebugStart(string className, string methodName, params object?[] context);
    void DebugEnd(string className, string methodName, params object?[] context);
    void Debug(string className, string methodName, string message, ESeverity severity = ESeverity.Low, params object?[] context);
    void Information(string className, string methodName, string message, ESeverity severity = ESeverity.Low, params object?[] context);
    void Warning(string className, string methodName, string message, ESeverity severity = ESeverity.Medium, params object?[] context);
    void Error(string className, string methodName, string message, Exception? exception = null, ESeverity severity = ESeverity.High, params object?[] context);
    void Critical(string className, string methodName, string message, Exception? exception = null, params object?[] context);
    Task DebugStartAsync(string className, string methodName, params object?[] context);
    Task DebugEndAsync(string className, string methodName, params object?[] context);
    Task DebugAsync(string className, string methodName, string message, ESeverity severity = ESeverity.Low, params object?[] context);
    Task InformationAsync(string className, string methodName, string message, ESeverity severity = ESeverity.Low, params object?[] context);
    Task WarningAsync(string className, string methodName, string message, ESeverity severity = ESeverity.Medium, params object?[] context);
    Task ErrorAsync(string className, string methodName, string message, Exception? exception = null, ESeverity severity = ESeverity.High, params object?[] context);
    Task CriticalAsync(string className, string methodName, string message, Exception? exception = null, params object?[] context);
    MethodLogScope Track(string className, string methodName, params object?[] context);
    ValueTask<MethodLogScope> TrackAsync(string className, string methodName, params object?[] context);
    Task WriteFailureAsync(string className, string methodName, Exception exception, int statusCode, string? safeMessage = null);
    Task WriteEventAsync(ApplicationLog entry);
}
