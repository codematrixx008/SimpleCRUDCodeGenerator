namespace ptsOffice.Api.Modules.AppChoicesGroups;

public interface IAppChoiceGroupService
{
    // Read Operations

    Task<AppChoiceGroupDto?> GetAsync(int id, CancellationToken ct);
    Task<object> ListAsync(string? search, int page, int pageSize, CancellationToken ct);
    Task<IReadOnlyList<AppChoiceGroupDto>> AllAsync(CancellationToken ct);
    Task<AppChoiceGroupDto?> ByKeyAsync(string key, CancellationToken ct);

    // Existing write / specialized operations

    Task<AppChoiceGroupDto> CreateAsync(CreateAppChoiceGroupCommand command, CancellationToken ct);
    Task<AppChoiceGroupDto?> PatchAsync(int id, PatchAppChoiceGroupCommand command, CancellationToken ct);
    Task<bool> DeleteAsync(int id, CancellationToken ct);
}
