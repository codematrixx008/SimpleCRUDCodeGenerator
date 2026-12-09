namespace ptsOffice.Api.Modules.ApplicationLogs;

public sealed class ApplicationLogQuery
{
    public DateTimeOffset? FromUtc
    {
        get; set;
    }
    public DateTimeOffset? ToUtc
    {
        get; set;
    }
    public string? Module
    {
        get; set;
    }
    public string? Source
    {
        get; set;
    }
    public string? Search
    {
        get; set;
    }
    public string? LogType
    {
        get; set;
    }
    public string? EventKind
    {
        get; set;
    }
    public int? UserId
    {
        get; set;
    }
    public int? StatusCode
    {
        get; set;
    }
}

public sealed record ApplicationLogScope
{
    public int UserId
    {
        get; init;
    }
    public string Kind { get; init; } = "list";
    public string Application { get; init; } = "";
    public DateTime FromUtc
    {
        get; init;
    }
    public DateTime ToUtc
    {
        get; init;
    }
    public long HighWatermark
    {
        get; init;
    }
    public DateTime ExpiresUtc
    {
        get; init;
    }
    public string? Module
    {
        get; init;
    }
    public string? Source
    {
        get; init;
    }
    public string? Search
    {
        get; init;
    }
    public string? LogType
    {
        get; init;
    }
    public string? EventKind
    {
        get; init;
    }
    public int? FilterUserId
    {
        get; init;
    }
    public int? StatusCode
    {
        get; init;
    }
    public long? SelectedId
    {
        get; init;
    }
}

public sealed class ApplicationLogDetailRow
{
    public long ApplicationLogId
    {
        get; set;
    }
    public Guid EventId
    {
        get; set;
    }
    public DateTime CreatedUtc
    {
        get; set;
    }
    public string Application { get; set; } = "";
    public string EventKind { get; set; } = "";
    public string LogType { get; set; } = "";
    public string Severity { get; set; } = "";
    public string Source { get; set; } = "";
    public string? RequestId
    {
        get; set;
    }
    public int? UserId
    {
        get; set;
    }
    public string? Module
    {
        get; set;
    }
    public string? Message
    {
        get; set;
    }
    public string? Exception
    {
        get; set;
    }
    public string? OtherInfo
    {
        get; set;
    }
    public bool ExceptionTruncated
    {
        get; set;
    }
    public bool ContextTruncated
    {
        get; set;
    }
    public double? DurationMs
    {
        get; set;
    }
    public string? Outcome
    {
        get; set;
    }
    public string? HttpMethod
    {
        get; set;
    }
    public string? Route
    {
        get; set;
    }
    public int? StatusCode
    {
        get; set;
    }
}
