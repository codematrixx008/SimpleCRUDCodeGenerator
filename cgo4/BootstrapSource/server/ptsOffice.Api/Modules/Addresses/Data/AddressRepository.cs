using ptsOffice.Api.Infrastructure.RelatedRecords;

namespace ptsOffice.Api.Modules.Addresses;
public sealed class AddressRepository(IRelatedRecordRepository records, IRelatedListRepository lists, IUtilLog? appLog = null) : IAddressRepository
{
    private static readonly RelatedRecordDefinition Definition = AddressRecordSchema.Definition;
    // Read Operations

    public async Task<AddressDto?> GetAsync(int id, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AddressRepository), "Get");
        try
        {
            return MethodLogScope.Result<AddressDto?>(_methodLog, await (records.Get<AddressDto>(Definition, id, ct)));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    public async Task<object> ListAsync(RelatedListQuery query, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AddressRepository), "List");
        try
        {
            return MethodLogScope.Result<object>(_methodLog, await (lists.List(Definition, query, ct)));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    public async Task<object> DistinctAsync(RelatedListQuery query, string columnId, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AddressRepository), "Distinct");
        try
        {
            return MethodLogScope.Result<object>(_methodLog, await (lists.Distinct(Definition, query, columnId, ct)));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    public async Task<object> ExportAsync(RelatedExportRequest query, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AddressRepository), "Export");
        try
        {
            return MethodLogScope.Result<object>(_methodLog, await (lists.Export(Definition, query, ct)));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    // Write Operations

    public async Task<AddressDto> CreateAsync(CreateAddressCommand command, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AddressRepository), "Create");
        try
        {
            return MethodLogScope.Result<AddressDto>(_methodLog, await (records.Create<AddressDto>(Definition, MapCreate(command), ct)));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    public async Task<AddressDto?> PatchAsync(int id, PatchAddressCommand command, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AddressRepository), "Patch");
        try
        {
            return MethodLogScope.Result<AddressDto?>(_methodLog, await (records.Patch<AddressDto>(Definition, id, MapPatch(command), ct)));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    public async Task<bool> DeleteAsync(int id, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AddressRepository), "Delete");
        try
        {
            return MethodLogScope.Result<bool>(_methodLog, await (records.Delete(Definition, id, ct)));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    // Explicit internal SQL parameter mapping. Keys are server-owned constants,
    // never taken from arbitrary request JSON or caller-supplied field names.
    private static IReadOnlyDictionary<string, object?> MapCreate(CreateAddressCommand command)
    {
        ArgumentNullException.ThrowIfNull(command);
        return new Dictionary<string, object?>(StringComparer.Ordinal)
        {
            ["entityTypeId"] = command.EntityTypeId,
            ["entityId"] = command.EntityId,
            ["addressType"] = command.AddressType,
            ["completeAddress"] = command.CompleteAddress,
            ["map"] = command.Map,
        };
    }

    private static IReadOnlyDictionary<string, object?> MapPatch(PatchAddressCommand command)
    {
        ArgumentNullException.ThrowIfNull(command);
        var values = new Dictionary<string, object?>(StringComparer.Ordinal);
        AddValue(values, "entityTypeId", command.EntityTypeId);
        AddValue(values, "entityId", command.EntityId);
        AddValue(values, "addressType", command.AddressType);
        AddValue(values, "completeAddress", command.CompleteAddress);
        AddValue(values, "map", command.Map);
        return values;
    }

    private static void AddValue<T>(Dictionary<string, object?> values, string name,
        ptsOffice.Api.Shared.Application.FieldChange<T> change)
    {
        if (change.IsSpecified) values.Add(name, change.Value);
    }
}
