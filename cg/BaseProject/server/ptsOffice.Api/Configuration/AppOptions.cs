namespace ptsOffice.Api.Configuration;
public sealed class GridQueryOptions
{
    public int DefaultPageSize { get; set; } = 25;
    public int MaxPageSize { get; set; } = 250;
    public int DistinctValuesLimit { get; set; } = 500;
    public int MaxExportRows { get; set; } = 50000;
    // Keep the original effective execution timeout; QueryTimeoutSeconds is legacy configuration.
    public int QueryTimeoutSeconds { get; set; } = 60;
    public int ExecutionTimeoutSeconds { get; set; } = 120;
    public int DiagnosticTimeoutSeconds { get; set; } = 10;
    public int MetadataTimeoutSeconds { get; set; } = 30;
    public string ExecutionProcedure { get; set; } = "dbo.USP_Grid_Execute";
    public GridMetadataCacheOptions MetadataCache { get; set; } = new();

    public bool IsValid() => DefaultPageSize is >= 1 and <= 250
        && MaxPageSize >= DefaultPageSize && MaxPageSize <= 250
        && DistinctValuesLimit == 500
        && MaxExportRows is >= 1 and <= 50000
        && QueryTimeoutSeconds is >= 1 and <= 3600
        && ExecutionTimeoutSeconds is >= 1 and <= 3600
        && DiagnosticTimeoutSeconds is >= 1 and <= 3600
        && MetadataTimeoutSeconds is >= 1 and <= 3600
        && ExecutionProcedure == "dbo.USP_Grid_Execute"
        && MetadataCache is { AbsoluteExpirationSeconds: >= 1 and <= 3600, MaximumEntries: >= 1 and <= 10000 };
}

public sealed class GridMetadataCacheOptions
{
    // Opt in only after runtime/cache benchmark and deployment version discipline are verified.
    public bool Enabled { get; set; }
    public int AbsoluteExpirationSeconds { get; set; } = 300;
    public int MaximumEntries { get; set; } = 1000;
}
