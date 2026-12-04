namespace ptsOffice.Api.Modules.Toolbar;

/// <summary>Read use cases for Toolbar; HTTP access checks remain at the boundary.</summary>
public interface IToolbarService
{
    Task<ToolbarOverrideRow[]> ReadAsync(int childTabId, string sectionId, CancellationToken ct);
}
