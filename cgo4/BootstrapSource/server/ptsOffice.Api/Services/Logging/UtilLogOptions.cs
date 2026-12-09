namespace ptsOffice.Api.Services.Logging;

public sealed class UtilLogOptions
{
    public const string Section = "ApplicationLogging";
    public ELogType MinimumLogLevel { get; set; } = ELogType.Information;
    public bool EnableMethodTracking { get; set; }
    public bool EnableApiRequestLogging { get; set; } = true;
    public bool EnableClientErrorReporting { get; set; } = true;
    public string FallbackDirectory { get; set; } = "App_Data/logs";
    public int ConnectionTimeoutSeconds { get; set; } = 2;
    public int CommandTimeoutSeconds { get; set; } = 2;
    public int DatabaseRetryDelaySeconds { get; set; } = 15;
    public int MaxContextCharacters { get; set; } = 16384;
    public int MaxExceptionCharacters { get; set; } = 16384;
    public int FileRetentionDays { get; set; } = 7;
    public long MaxFileBytes { get; set; } = 10 * 1024 * 1024;
    public long MaxDirectoryBytes { get; set; } = 100 * 1024 * 1024;
    public int DatabaseRetentionDays { get; set; } = 30;
    public bool IsValid() => Enum.IsDefined(MinimumLogLevel) && !string.IsNullOrWhiteSpace(FallbackDirectory)
        && ConnectionTimeoutSeconds is >= 1 and <= 10 && CommandTimeoutSeconds is >= 1 and <= 10
        && DatabaseRetryDelaySeconds is >= 1 and <= 300 && MaxContextCharacters is >= 256 and <= 65536
        && MaxExceptionCharacters is >= 256 and <= 65536 && FileRetentionDays is >= 1 and <= 365
        && MaxFileBytes >= 65536 && MaxDirectoryBytes >= MaxFileBytes && DatabaseRetentionDays is >= 1 and <= 3650;
}
