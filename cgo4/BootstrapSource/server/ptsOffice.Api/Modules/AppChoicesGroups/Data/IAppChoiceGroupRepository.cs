namespace ptsOffice.Api.Modules.AppChoicesGroups;

/// <summary>Persistence contract for AppChoiceGroup.</summary>
public interface IAppChoiceGroupRepository
{
    // Read Operations

    Task<AppChoiceGroupDto?> GetAsync(int id, CancellationToken ct);

    Task<object> ListAsync(string? search, int page, int pageSize, CancellationToken ct);

    Task<IReadOnlyList<AppChoiceGroupDto>> AllAsync(CancellationToken ct);

    Task<AppChoiceGroupDto?> ByKeyAsync(string key, CancellationToken ct);


    // Write Operations

    Task<AppChoiceGroupDto> CreateAsync(CreateAppChoiceGroupCommand command, CancellationToken ct);

    Task<AppChoiceGroupDto?> PatchAsync(int id, PatchAppChoiceGroupCommand command, CancellationToken ct);

    Task<bool> DeleteAsync(int id, CancellationToken ct);
}
