namespace ptsOffice.Api.Modules.AppChoices;

/// <summary>Persistence contract for AppChoice.</summary>
public interface IAppChoiceRepository
{
    // Read Operations

    Task<AppChoiceDto?> GetAsync(int id, CancellationToken ct);

    Task<object> ListAsync(int? groupId, string? search, int page, int pageSize, CancellationToken ct);

    Task<AppChoiceOptionsResult> OptionsAsync(AppChoiceOptionsRequest request, CancellationToken ct);

    Task<object> UsageAsync(int? groupId, string? name, CancellationToken ct);


    // Write Operations

    Task<AppChoiceDto> CreateAsync(CreateAppChoiceCommand command, CancellationToken ct);

    Task<AppChoiceDto?> PatchAsync(int id, PatchAppChoiceCommand command, CancellationToken ct);

    Task<bool> DeleteAsync(int id, CancellationToken ct);
}
