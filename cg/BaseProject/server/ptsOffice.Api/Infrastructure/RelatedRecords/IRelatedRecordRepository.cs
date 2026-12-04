namespace ptsOffice.Api.Infrastructure.RelatedRecords;

public interface IRelatedRecordRepository
{
    // Read Operations

    Task<T?> Get<T>(RelatedRecordDefinition spec, int id, CancellationToken ct)
        where T : class;


    // Write Operations

    Task<T> Create<T>(RelatedRecordDefinition spec, IReadOnlyDictionary<string, object?> input, CancellationToken ct)
        where T : class;

    Task<T?> Patch<T>(RelatedRecordDefinition spec, int id, IReadOnlyDictionary<string, object?> input, CancellationToken ct)
        where T : class;

    Task<bool> Delete(RelatedRecordDefinition spec, int id, CancellationToken ct);
}
