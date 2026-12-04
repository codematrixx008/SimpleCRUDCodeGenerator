using ptsOffice.Api.Infrastructure.RelatedRecords;

namespace ptsOffice.Api.Modules.PhoneNumbers;

/// <summary>Persistence contract for Phone.</summary>
public interface IPhoneRepository
{
    // Read Operations

    Task<PhoneDto?> GetAsync(int id, CancellationToken ct);

    Task<object> ListAsync(RelatedListQuery query, CancellationToken ct);

    Task<object> DistinctAsync(RelatedListQuery query, string columnId, CancellationToken ct);

    Task<object> ExportAsync(RelatedExportRequest query, CancellationToken ct);


    // Write Operations

    Task<PhoneDto> CreateAsync(CreatePhoneCommand command, CancellationToken ct);

    Task<PhoneDto?> PatchAsync(int id, PatchPhoneCommand command, CancellationToken ct);

    Task<bool> DeleteAsync(int id, CancellationToken ct);
}
