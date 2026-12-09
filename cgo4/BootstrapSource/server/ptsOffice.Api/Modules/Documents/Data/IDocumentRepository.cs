using ptsOffice.Api.Infrastructure.RelatedRecords;
using ptsOffice.Api.Shared.Application;

namespace ptsOffice.Api.Modules.Documents;

/// <summary>Persistence contract for Document.</summary>
public interface IDocumentRepository
{
    // Read Operations

    Task<DocumentRecord> GetAsync(int id, EntityOwner owner, CancellationToken ct);

    Task<DocumentContent> ContentAsync(int id, EntityOwner owner, CancellationToken ct);

    Task<DocumentContent> VersionContentAsync(int versionId, EntityOwner owner, CancellationToken ct);

    Task<DocumentLifecycle> LifecycleAsync(int id, EntityOwner owner, CancellationToken ct);


    // Write Operations

    Task<DocumentRecord> CreateAsync(CreateDocumentCommand command, CancellationToken ct);

    Task<DocumentRecord> CreateOnceAsync(BatchDocumentCreateCommand command, CancellationToken ct);

    Task<DocumentRecord> PatchAsync(PatchDocumentCommand command, CancellationToken ct);

    Task<DocumentRecord> ReplaceAsync(ReplaceDocumentFileCommand command, CancellationToken ct);


    // Validation Operations

    Task ValidateTypeAsync(int? choice, CancellationToken ct);


    // Specialized Operations

    Task<DocumentLifecycle> LifecycleWriteAsync(DocumentLifecycleCommand command,
        IFileAssetAvailability files, CancellationToken ct);
}
