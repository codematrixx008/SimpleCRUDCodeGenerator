namespace ptsOffice.Api.Modules.EntityTypes;

/// <summary>Persistence contract for EntityType.</summary>
public interface IEntityTypeRepository
{
    // Read Operations

    Task<EntityTypeDto?> GetAsync(int id, CancellationToken ct);

    Task<IReadOnlyList<EntityTypeDto>> ListAsync(bool activeOnly, CancellationToken ct);
}
