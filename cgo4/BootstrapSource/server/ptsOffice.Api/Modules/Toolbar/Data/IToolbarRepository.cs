namespace ptsOffice.Api.Modules.Toolbar;

/// <summary>Persistence contract for Toolbar.</summary>
public interface IToolbarRepository
{
    // Read Operations

    Task<ToolbarOverrideRow[]> ReadAsync(int childTabId, string sectionId, CancellationToken ct);
}
