namespace ptsOffice.Api.Modules.AppChoicesGroups;

/// <summary>Typed write use-case entrypoint. Preserve current repository ordering:
/// Group Create validates before INSERT, Patch reads first, and Delete checks usage.
/// Those database-dependent operations are kept together until SQL parity is proven.
/// </summary>
public sealed class AppChoiceGroupService(IAppChoiceGroupRepository writes, IUtilLog? appLog = null) : IAppChoiceGroupService
{
    // Read Operations

    public async Task<AppChoiceGroupDto?> GetAsync(int id, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(AppChoiceGroupService), nameof(GetAsync));
        try { return MethodLogScope.Result<AppChoiceGroupDto?>(scope, await writes.GetAsync(id, ct)); }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    public async Task<object> ListAsync(string? search, int page, int pageSize, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(AppChoiceGroupService), nameof(ListAsync));
        try { return MethodLogScope.Result<object>(scope, await writes.ListAsync(search, page, pageSize, ct)); }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    public async Task<IReadOnlyList<AppChoiceGroupDto>> AllAsync(CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(AppChoiceGroupService), nameof(AllAsync));
        try { return MethodLogScope.Result<IReadOnlyList<AppChoiceGroupDto>>(scope, await writes.AllAsync(ct)); }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    public async Task<AppChoiceGroupDto?> ByKeyAsync(string key, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(AppChoiceGroupService), nameof(ByKeyAsync));
        try { return MethodLogScope.Result<AppChoiceGroupDto?>(scope, await writes.ByKeyAsync(key, ct)); }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    // Existing write / specialized operations
    public Task<AppChoiceGroupDto> CreateAsync(CreateAppChoiceGroupCommand command, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(command);
        return writes.CreateAsync(command, ct);
    }

    public Task<AppChoiceGroupDto?> PatchAsync(int id, PatchAppChoiceGroupCommand command, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(command);
        return writes.PatchAsync(id, command, ct);
    }

    public Task<bool> DeleteAsync(int id, CancellationToken ct) => writes.DeleteAsync(id, ct);
}
