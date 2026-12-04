using ptsOffice.Api.Infrastructure.RelatedRecords;

namespace ptsOffice.Api.Modules.Addresses;

/// <summary>Persistence contract for Address.</summary>
public interface IAddressRepository
{
    // Read Operations

    Task<AddressDto?> GetAsync(int id, CancellationToken ct);

    Task<object> ListAsync(RelatedListQuery query, CancellationToken ct);

    Task<object> DistinctAsync(RelatedListQuery query, string columnId, CancellationToken ct);

    Task<object> ExportAsync(RelatedExportRequest query, CancellationToken ct);


    // Write Operations

    Task<AddressDto> CreateAsync(CreateAddressCommand command, CancellationToken ct);

    Task<AddressDto?> PatchAsync(int id, PatchAddressCommand command, CancellationToken ct);

    Task<bool> DeleteAsync(int id, CancellationToken ct);
}
