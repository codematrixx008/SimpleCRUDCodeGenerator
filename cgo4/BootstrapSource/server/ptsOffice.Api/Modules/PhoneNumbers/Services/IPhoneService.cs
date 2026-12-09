using ptsOffice.Api.Infrastructure.RelatedRecords;

namespace ptsOffice.Api.Modules.PhoneNumbers;

public interface IPhoneService
{
    // Read Operations

    Task<PhoneDto?> GetAsync(int id, CancellationToken ct);
    Task<object> ListAsync(RelatedListQuery query, CancellationToken ct);
    Task<object> DistinctAsync(RelatedListQuery query, string columnId, CancellationToken ct);
    Task<object> ExportAsync(RelatedExportRequest query, CancellationToken ct);

    // Existing write / specialized operations

    Task<PhoneDto> CreateAsync(CreatePhoneCommand command, CancellationToken ct);
    Task<PhoneDto?> PatchAsync(int id, PatchPhoneCommand command, CancellationToken ct);
    Task<bool> DeleteAsync(int id, CancellationToken ct);
}
