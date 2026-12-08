namespace ptsOffice.Api.Modules.AppChoices;

/// <summary>Application-facing write use cases. SQL consistency and value precedence
/// remain in the repository until the baseline SQL contract tests can prove a safe split.
/// In particular, group resolution precedes Create field validation in the existing flow.
/// </summary>
public sealed class AppChoiceService(IAppChoiceRepository writes, IUtilLog? appLog = null) : IAppChoiceService
{
    // Read Operations

    public async Task<AppChoiceDto?> GetAsync(int id, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(AppChoiceService), nameof(GetAsync));
        try { return MethodLogScope.Result<AppChoiceDto?>(scope, await writes.GetAsync(id, ct)); }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    public async Task<object> ListAsync(int? groupId, string? search, int page, int pageSize, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(AppChoiceService), nameof(ListAsync));
        try { return MethodLogScope.Result<object>(scope, await writes.ListAsync(groupId, search, page, pageSize, ct)); }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    public async Task<AppChoiceOptionsResult> OptionsAsync(AppChoiceOptionsRequest request, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(AppChoiceService), nameof(OptionsAsync));
        try { return MethodLogScope.Result<AppChoiceOptionsResult>(scope, await writes.OptionsAsync(request, ct)); }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    public async Task<object> UsageAsync(int? groupId, string? name, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(AppChoiceService), nameof(UsageAsync));
        try { return MethodLogScope.Result<object>(scope, await writes.UsageAsync(groupId, name, ct)); }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    // Existing write / specialized operations
    public Task<AppChoiceDto> CreateAsync(CreateAppChoiceCommand command, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(command);
        return writes.CreateAsync(command, ct);
    }

    public Task<AppChoiceDto?> PatchAsync(int id, PatchAppChoiceCommand command, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(command);
        return writes.PatchAsync(id, command, ct);
    }

    public Task<bool> DeleteAsync(int id, CancellationToken ct) => writes.DeleteAsync(id, ct);
}
