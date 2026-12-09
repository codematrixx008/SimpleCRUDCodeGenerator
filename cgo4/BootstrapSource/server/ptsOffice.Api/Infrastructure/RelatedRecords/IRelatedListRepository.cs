namespace ptsOffice.Api.Infrastructure.RelatedRecords;

public interface IRelatedListRepository
{
    // Read Operations

    Task<object> List(RelatedRecordDefinition spec, RelatedListQuery query, CancellationToken ct);

    Task<object> Distinct(RelatedRecordDefinition spec, RelatedListQuery query, string columnId, CancellationToken ct);

    Task<object> Export(RelatedRecordDefinition spec, RelatedExportRequest request, CancellationToken ct);
}
