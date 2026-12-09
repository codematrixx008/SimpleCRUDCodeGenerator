namespace ptsOffice.Api.Modules.EntityTypes;

public sealed class EntityTypeService(IEntityTypeRepository repository, IUtilLog? appLog = null) : IEntityTypeService
{
    // Read Operations

    public async Task<EntityTypeDto?> GetAsync(int id, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(EntityTypeService), nameof(GetAsync));
        try { return MethodLogScope.Result<EntityTypeDto?>(scope, await repository.GetAsync(id, ct)); }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    public async Task<IReadOnlyList<EntityTypeDto>> ListAsync(bool activeOnly, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(EntityTypeService), nameof(ListAsync));
        try { return MethodLogScope.Result<IReadOnlyList<EntityTypeDto>>(scope, await repository.ListAsync(activeOnly, ct)); }
        catch (Exception error) { scope?.Failed(error); throw; }
    }
}
