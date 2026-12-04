using ptsOffice.Api.Infrastructure.RelatedRecords;

using ptsOffice.Api.Shared.Application;

namespace ptsOffice.Api.Modules.Documents;

/// <summary>Application use cases. Existing transactional rules, idempotency and
/// owner rechecks stay in Data. The HTTP boundary owns multipart streams/leases
/// and discard-after-error compensation, preserving the current upload policy.</summary>
public sealed class DocumentService(
    IDocumentRepository writes, IFileAssetAvailability files,
    IUtilLog? appLog = null) : IDocumentService
{
    // Read Operations

    public async Task<DocumentRecord> GetAsync(int id, EntityOwner owner, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(DocumentService), nameof(GetAsync));
        try { return MethodLogScope.Result<DocumentRecord>(scope, await writes.GetAsync(id, owner, ct)); }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    public async Task<DocumentContent> ContentAsync(int id, EntityOwner owner, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(DocumentService), nameof(ContentAsync));
        try { return MethodLogScope.Result<DocumentContent>(scope, await writes.ContentAsync(id, owner, ct)); }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    public async Task<DocumentContent> VersionContentAsync(int versionId, EntityOwner owner, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(DocumentService), nameof(VersionContentAsync));
        try { return MethodLogScope.Result<DocumentContent>(scope, await writes.VersionContentAsync(versionId, owner, ct)); }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    public async Task<DocumentLifecycle> LifecycleAsync(int id, EntityOwner owner, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(DocumentService), nameof(LifecycleAsync));
        try { return MethodLogScope.Result<DocumentLifecycle>(scope, await writes.LifecycleAsync(id, owner, ct)); }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    // Existing write / specialized operations
    public async Task ValidateTypeAsync(int? choice, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(DocumentService), nameof(ValidateTypeAsync));
        try { await writes.ValidateTypeAsync(choice, ct); }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    public async Task<DocumentRecord> CreateAsync(CreateDocumentCommand command, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(DocumentService), nameof(CreateAsync));
        try
        {
            ArgumentNullException.ThrowIfNull(command);
            return MethodLogScope.Result<DocumentRecord>(scope, await writes.CreateAsync(command, ct));
        }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    public async Task<DocumentRecord> PatchAsync(PatchDocumentCommand command, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(DocumentService), nameof(PatchAsync));
        try
        {
            ArgumentNullException.ThrowIfNull(command);
            return MethodLogScope.Result<DocumentRecord>(scope, await writes.PatchAsync(command, ct));
        }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    public async Task<DocumentRecord> ReplaceAsync(ReplaceDocumentFileCommand command, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(DocumentService), nameof(ReplaceAsync));
        try
        {
            ArgumentNullException.ThrowIfNull(command);
            return MethodLogScope.Result<DocumentRecord>(scope, await writes.ReplaceAsync(command, ct));
        }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    public async Task<DocumentRecord> CreateOnceAsync(BatchDocumentCreateCommand command, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(DocumentService), nameof(CreateOnceAsync));
        try
        {
            ArgumentNullException.ThrowIfNull(command);
            return MethodLogScope.Result<DocumentRecord>(scope, await writes.CreateOnceAsync(command, ct));
        }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    public async Task<DocumentLifecycle> LifecycleWriteAsync(DocumentLifecycleCommand command, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(DocumentService), nameof(LifecycleWriteAsync));
        try
        {
            ArgumentNullException.ThrowIfNull(command);
            return MethodLogScope.Result<DocumentLifecycle>(scope, await writes.LifecycleWriteAsync(command, files, ct));
        }
        catch (Exception error) { scope?.Failed(error); throw; }
    }
}
