using ptsOffice.Api.Shared.Application;

namespace ptsOffice.Api.Modules.Skills;

/// <summary>Persistence contract for Skill.</summary>
/// <remarks>Coordinated writes require the MasterData transaction boundary.</remarks>
public interface ISkillRepository
{
    // Read Operations

    Task<SkillDto?> GetAsync(int id, CancellationToken ct);


    // Write Operations

    Task<SkillDto?> GetForUpdateAsync(int id, CancellationToken ct);

    Task<SkillDto> CreateAsync(SkillWrite values, CancellationToken ct);

    Task<SkillDto> PatchAsync(int id, SkillWrite values, CancellationToken ct);

    Task<bool> DeleteAsync(int id, CancellationToken ct);
}
