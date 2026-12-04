using ptsOffice.Api.Infrastructure.RelatedRecords;

namespace ptsOffice.Api.Modules.Documents;

/// <summary>Typed document use cases, including idempotent batch and lifecycle actions.</summary>
public interface IDocumentService
{
    // Read Operations

    Task<DocumentRecord> GetAsync(int id, EntityOwner owner, CancellationToken ct);
    Task<DocumentContent> ContentAsync(int id, EntityOwner owner, CancellationToken ct);
    Task<DocumentContent> VersionContentAsync(int versionId, EntityOwner owner, CancellationToken ct);
    Task<DocumentLifecycle> LifecycleAsync(int id, EntityOwner owner, CancellationToken ct);

    // Existing write / specialized operations

    Task ValidateTypeAsync(int? choice, CancellationToken ct);
    Task<DocumentRecord> CreateAsync(CreateDocumentCommand command, CancellationToken ct);
    Task<DocumentRecord> PatchAsync(PatchDocumentCommand command, CancellationToken ct);
    Task<DocumentRecord> ReplaceAsync(ReplaceDocumentFileCommand command, CancellationToken ct);
    Task<DocumentRecord> CreateOnceAsync(BatchDocumentCreateCommand command, CancellationToken ct);
    Task<DocumentLifecycle> LifecycleWriteAsync(DocumentLifecycleCommand command, CancellationToken ct);
}
