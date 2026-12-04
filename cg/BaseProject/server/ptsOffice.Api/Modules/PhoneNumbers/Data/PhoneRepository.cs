using ptsOffice.Api.Infrastructure.RelatedRecords;

namespace ptsOffice.Api.Modules.PhoneNumbers;
public sealed class PhoneRepository(IRelatedRecordRepository records, IRelatedListRepository lists, IUtilLog? appLog = null) : IPhoneRepository
{
    private static readonly RelatedRecordDefinition Definition = PhoneRecordSchema.Definition;
    // Read Operations

    public async Task<PhoneDto?> GetAsync(int id, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(PhoneRepository), "Get");
        try
        {
            return MethodLogScope.Result<PhoneDto?>(_methodLog, await (records.Get<PhoneDto>(Definition, id, ct)));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    public async Task<object> ListAsync(RelatedListQuery query, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(PhoneRepository), "List");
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
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(PhoneRepository), "Distinct");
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
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(PhoneRepository), "Export");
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

    public async Task<PhoneDto> CreateAsync(CreatePhoneCommand command, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(PhoneRepository), "Create");
        try
        {
            return MethodLogScope.Result<PhoneDto>(_methodLog, await (records.Create<PhoneDto>(Definition, MapCreate(command), ct)));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    public async Task<PhoneDto?> PatchAsync(int id, PatchPhoneCommand command, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(PhoneRepository), "Patch");
        try
        {
            return MethodLogScope.Result<PhoneDto?>(_methodLog, await (records.Patch<PhoneDto>(Definition, id, MapPatch(command), ct)));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    public async Task<bool> DeleteAsync(int id, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(PhoneRepository), "Delete");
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
    private static IReadOnlyDictionary<string, object?> MapCreate(CreatePhoneCommand command)
    {
        ArgumentNullException.ThrowIfNull(command);
        return new Dictionary<string, object?>(StringComparer.Ordinal)
        {
            ["employeeId"] = command.EmployeeId,
            ["phoneType"] = command.PhoneType,
            ["dial"] = command.Dial,
            ["fullPhone"] = command.FullPhone,
            ["remarks"] = command.Remarks,
        };
    }

    private static IReadOnlyDictionary<string, object?> MapPatch(PatchPhoneCommand command)
    {
        ArgumentNullException.ThrowIfNull(command);
        var values = new Dictionary<string, object?>(StringComparer.Ordinal);
        AddValue(values, "employeeId", command.EmployeeId);
        AddValue(values, "phoneType", command.PhoneType);
        AddValue(values, "dial", command.Dial);
        AddValue(values, "fullPhone", command.FullPhone);
        AddValue(values, "remarks", command.Remarks);
        return values;
    }

    private static void AddValue<T>(Dictionary<string, object?> values, string name,
        ptsOffice.Api.Shared.Application.FieldChange<T> change)
    {
        if (change.IsSpecified) values.Add(name, change.Value);
    }
}
