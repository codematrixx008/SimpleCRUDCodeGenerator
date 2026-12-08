namespace ptsOffice.Api.Services.Logging;

public enum ELogType { Debug, Information, Warning, Error, Critical }
public enum ESeverity { Low, Medium, High, Critical }

public sealed record ApplicationLog
{
    public Guid EventId { get; init; } = Guid.NewGuid();
    public DateTime CreatedUtc { get; init; } = DateTime.UtcNow;
    public string Application { get; init; } = "";
    public string EventKind { get; init; } = "ApplicationEvent";
    public string LogType { get; init; } = "Information";
    public string Severity { get; init; } = "Low";
    public string Source { get; init; } = "Application";
    public string? RequestId { get; init; }
    public int? UserId { get; init; }
    public string? Module { get; init; }
    public string? Message { get; init; }
    public string? Exception { get; init; }
    public string? OtherInfo { get; init; }
    public double? DurationMs { get; init; }
    public string? Outcome { get; init; }
    public string? HttpMethod { get; init; }
    public string? Route { get; init; }
    public int? StatusCode { get; init; }
}
