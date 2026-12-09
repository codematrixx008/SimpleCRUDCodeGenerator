namespace ptsOffice.Api.Modules.ApplicationLogs;

/// <summary>Persistence contract for ApplicationLog.</summary>
public interface IApplicationLogRepository
{
    // Read Operations

    Task<long> HighWatermark(string application, CancellationToken ct);

    Task<object> Summary(ApplicationLogScope scope, CancellationToken ct);

    Task<string> Reference(long id, string application, CancellationToken ct);

    Task<ApplicationLogDetailRow> Detail(long id, string application, CancellationToken ct);

    Task<(ApplicationLogDetailRow? Row, int Count)> Related(ApplicationLogDetailRow selected, CancellationToken ct);
}
