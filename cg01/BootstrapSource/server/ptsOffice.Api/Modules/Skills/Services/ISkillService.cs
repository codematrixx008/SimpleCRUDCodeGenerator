namespace ptsOffice.Api.Modules.Skills;

public interface ISkillService
{
    // Read Operations

    Task<SkillDto?> GetAsync(int id, CancellationToken ct);

    // Existing write / specialized operations

    Task<SkillDto> CreateAsync(CreateSkillCommand command, CancellationToken ct);
    Task<SkillDto?> PatchAsync(int id, PatchSkillCommand command, CancellationToken ct);
    Task<bool> DeleteAsync(int id, CancellationToken ct);
}
