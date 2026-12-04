namespace ptsOffice.Api.Modules.EntityTypes;

/// <summary>Read use cases for EntityType; HTTP access checks remain at the boundary.</summary>
public interface IEntityTypeService
{
    Task<EntityTypeDto?> GetAsync(int id, CancellationToken ct);
    Task<IReadOnlyList<EntityTypeDto>> ListAsync(bool activeOnly, CancellationToken ct);
}
