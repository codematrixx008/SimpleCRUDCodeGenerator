namespace ptsOffice.Api.Modules.States;

public interface IStateService
{
    // Read Operations

    Task<StateDto?> GetAsync(int id, CancellationToken ct);

    // Existing write / specialized operations

    Task<StateDto> CreateAsync(CreateStateCommand command, CancellationToken ct);
    Task<StateDto?> PatchAsync(int id, PatchStateCommand command, CancellationToken ct);
    Task<bool> DeleteAsync(int id, CancellationToken ct);
}
