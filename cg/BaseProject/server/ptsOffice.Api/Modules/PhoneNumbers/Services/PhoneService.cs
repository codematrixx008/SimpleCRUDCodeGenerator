using ptsOffice.Api.Infrastructure.RelatedRecords;

namespace ptsOffice.Api.Modules.PhoneNumbers;

/// <summary>Typed use-case boundary. The existing related-record repository
/// preserves owner validation and single-transaction SQL semantics.</summary>
public sealed class PhoneService(IPhoneRepository writes, IUtilLog? appLog = null) : IPhoneService
{
    // Read Operations

    public async Task<PhoneDto?> GetAsync(int id, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(PhoneService), nameof(GetAsync));
        try { return MethodLogScope.Result<PhoneDto?>(scope, await writes.GetAsync(id, ct)); }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    public async Task<object> ListAsync(RelatedListQuery query, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(PhoneService), nameof(ListAsync));
        try { return MethodLogScope.Result<object>(scope, await writes.ListAsync(query, ct)); }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    public async Task<object> DistinctAsync(RelatedListQuery query, string columnId, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(PhoneService), nameof(DistinctAsync));
        try { return MethodLogScope.Result<object>(scope, await writes.DistinctAsync(query, columnId, ct)); }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    public async Task<object> ExportAsync(RelatedExportRequest query, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(PhoneService), nameof(ExportAsync));
        try { return MethodLogScope.Result<object>(scope, await writes.ExportAsync(query, ct)); }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    // Existing write / specialized operations
    public async Task<PhoneDto> CreateAsync(CreatePhoneCommand command, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(PhoneService), nameof(CreateAsync));
        try
        {
            ArgumentNullException.ThrowIfNull(command);
            return MethodLogScope.Result<PhoneDto>(scope, await writes.CreateAsync(command, ct));
        }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    public async Task<PhoneDto?> PatchAsync(int id, PatchPhoneCommand command, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(PhoneService), nameof(PatchAsync));
        try
        {
            ArgumentNullException.ThrowIfNull(command);
            return MethodLogScope.Result<PhoneDto?>(scope, await writes.PatchAsync(id, command, ct));
        }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    public async Task<bool> DeleteAsync(int id, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(PhoneService), nameof(DeleteAsync));
        try { return MethodLogScope.Result<bool>(scope, await writes.DeleteAsync(id, ct)); }
        catch (Exception error) { scope?.Failed(error); throw; }
    }
}
