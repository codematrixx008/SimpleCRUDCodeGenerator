namespace ptsOffice.Api.Modules.ApplicationLogs;

public sealed class ApplicationLogService(IApplicationLogRepository repository, IUtilLog? appLog = null) : IApplicationLogService
{
    // Read Operations

    public async Task<long> HighWatermark(string application, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(ApplicationLogService), nameof(HighWatermark));
        try { return MethodLogScope.Result<long>(scope, await repository.HighWatermark(application, ct)); }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    public async Task<object> Summary(ApplicationLogScope scope, CancellationToken ct)
    {
        await using var trace = appLog is null ? null : await appLog.TrackAsync(nameof(ApplicationLogService), nameof(Summary));
        try { return MethodLogScope.Result<object>(trace, await repository.Summary(scope, ct)); }
        catch (Exception error) { trace?.Failed(error); throw; }
    }

    public async Task<string> Reference(long id, string application, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(ApplicationLogService), nameof(Reference));
        try { return MethodLogScope.Result<string>(scope, await repository.Reference(id, application, ct)); }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    public async Task<ApplicationLogDetailRow> Detail(long id, string application, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(ApplicationLogService), nameof(Detail));
        try { return MethodLogScope.Result<ApplicationLogDetailRow>(scope, await repository.Detail(id, application, ct)); }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    public async Task<(ApplicationLogDetailRow? Row, int Count)> Related(ApplicationLogDetailRow selected, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(ApplicationLogService), nameof(Related));
        try { return MethodLogScope.Result<(ApplicationLogDetailRow? Row, int Count)>(scope, await repository.Related(selected, ct)); }
        catch (Exception error) { scope?.Failed(error); throw; }
    }
}
