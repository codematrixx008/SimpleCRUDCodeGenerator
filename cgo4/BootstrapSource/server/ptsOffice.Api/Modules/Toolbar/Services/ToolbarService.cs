namespace ptsOffice.Api.Modules.Toolbar;

public sealed class ToolbarService(IToolbarRepository repository, IUtilLog? appLog = null) : IToolbarService
{
    // Read Operations

    public async Task<ToolbarOverrideRow[]> ReadAsync(int childTabId, string sectionId, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(ToolbarService), nameof(ReadAsync));
        try { return MethodLogScope.Result<ToolbarOverrideRow[]>(scope, await repository.ReadAsync(childTabId, sectionId, ct)); }
        catch (Exception error) { scope?.Failed(error); throw; }
    }
}
