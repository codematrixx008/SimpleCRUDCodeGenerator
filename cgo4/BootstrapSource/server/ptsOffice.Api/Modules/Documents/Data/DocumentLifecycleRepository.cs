using Dapper;
using ptsOffice.Api.Infrastructure.Files;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Infrastructure.Database;
using ptsOffice.Api.Infrastructure.RelatedRecords;
using ptsOffice.Api.Shared.Application;
namespace ptsOffice.Api.Modules.Documents;

public sealed record DocumentLifecycle(int DocumentId, string Title, bool IsDeleted, DateTime? RestoreUntilUtc, byte[] RowVersion);
[System.Text.Json.Serialization.JsonUnmappedMemberHandling(System.Text.Json.Serialization.JsonUnmappedMemberHandling.Disallow)]
public sealed record DocumentLifecycleAction(string? RowVersion, Guid OperationId, int? VersionId = null);
public sealed partial class DocumentRepository
{
    // Read Operations

    public async Task<DocumentContent> VersionContentAsync(int versionId, EntityOwner owner, CancellationToken ct)
    {
        await using var trace = appLog is null ? null : await appLog.TrackAsync(nameof(DocumentRepository), "VersionContent");
        return await commands.QuerySingleOrDefaultAsync<DocumentContent>("""
            SELECT f.StorageKey,f.OriginalName,f.MimeType FROM dbo.DocumentFileVersions v
            JOIN dbo.Documents d ON d.DocumentId=v.DocumentId JOIN dbo.FileAsset f ON f.Id=v.FileAssetId
            WHERE v.Id=@versionId AND d.EntityTypeId=@EntityTypeId AND d.EntityId=@EntityId AND d.IsDeleted=0
              AND f.IsDeleted=0 AND f.AssetPurpose='Document';
            """, new
        {
            versionId,
            owner.EntityTypeId,
            owner.EntityId
        }, ct: ct) ?? throw Missing();
    }

    public async Task<DocumentLifecycle> LifecycleAsync(int id, EntityOwner owner, CancellationToken ct)
    {
        await using var trace = appLog is null ? null : await appLog.TrackAsync(nameof(DocumentRepository), "Lifecycle");
        return await commands.QuerySingleOrDefaultAsync<DocumentLifecycle>("""
            SELECT DocumentId,Title,IsDeleted,RestoreUntilUtc,RowVersion FROM dbo.Documents
            WHERE DocumentId=@id AND EntityTypeId=@EntityTypeId AND EntityId=@EntityId;
            """, new
        {
            id,
            owner.EntityTypeId,
            owner.EntityId
        }, ct: ct) ?? throw Missing();
    }

    // Write Operations

    public Task<DocumentRecord> CreateOnceAsync(BatchDocumentCreateCommand command, CancellationToken ct) =>
        CreateOnce(command.Owner, command.Title, command.File, command.OperationId, ct);

    // Specialized Operations

    public Task<DocumentLifecycle> LifecycleWriteAsync(DocumentLifecycleCommand command,
        IFileAssetAvailability files, CancellationToken ct) =>
        LifecycleWrite(command.Id, command.Owner, command.Operation,
            new DocumentLifecycleAction(command.RowVersion, command.OperationId, command.VersionId),
            command.RestoreDays, files, ct);

    public async Task<DocumentLifecycle> LifecycleWrite(int id, EntityOwner owner, string action, DocumentLifecycleAction input, int restoreDays, IFileAssetAvailability storage, CancellationToken ct)
    {
        await using var trace = appLog is null ? null : await appLog.TrackAsync(nameof(DocumentRepository), nameof(LifecycleWrite));
        if (!owner.CanWrite || input.OperationId == Guid.Empty || action is not ("delete" or "restore" or "restore-version"))
            throw new ApiProblem(422, "Invalid document action.");
        var expected = OwnedRecordInput.Version(input.RowVersion);
        await using var db = connections.Create();
        await db.OpenAsync(ct);
        await using var tx = await db.BeginTransactionAsync(ct);
        await MasterDataWrite.Lock(db, tx, ct);
        await EntityOwnerAccess.VerifyOwner(db, tx, owner, ct);
        var prior = await DbCommandAdapter.ForOwnedConnection(db, tx, ct).SingleOrDefaultAsync<LifecycleOperation>("SELECT DocumentId,Action,VersionId FROM dbo.DocumentOperations WHERE UserId=@UserId AND OperationId=@OperationId", new
        {
            owner.UserId,
            input.OperationId
        });
        if (prior is not null)
        {
            if (prior.DocumentId != id || prior.Action != action || prior.VersionId != input.VersionId)
                throw OwnedRecordInput.Conflict();
            await tx.CommitAsync(ct);
            return await LifecycleAsync(id, owner, ct);
        }
        var current = await DbCommandAdapter.ForOwnedConnection(db, tx, ct).SingleOrDefaultAsync<DocumentLifecycle>("SELECT DocumentId,Title,IsDeleted,RestoreUntilUtc,RowVersion FROM dbo.Documents WITH(UPDLOCK,HOLDLOCK) WHERE DocumentId=@id AND EntityTypeId=@EntityTypeId AND EntityId=@EntityId", new
        {
            id,
            owner.EntityTypeId,
            owner.EntityId
        }) ?? throw Missing();
        if (!current.RowVersion.AsSpan().SequenceEqual(expected))
            throw OwnedRecordInput.Conflict();
        int? asset = null;
        if (action == "restore-version")
        {
            if (current.IsDeleted || input.VersionId is not > 0)
                throw new ApiProblem(422, "Choose a retained version of an active document.");
            asset = await DbCommandAdapter.ForOwnedConnection(db, tx, ct).SingleOrDefaultAsync<int?>("SELECT FileAssetId FROM dbo.DocumentFileVersions WHERE Id=@versionId AND DocumentId=@id", new
            {
                versionId = input.VersionId,
                id
            });
            if (asset is null)
                throw Missing();
        }
        else if (action == "restore")
        {
            if (!current.IsDeleted || current.RestoreUntilUtc is null || current.RestoreUntilUtc <= DateTime.UtcNow)
                throw new ApiProblem(422, "This document is outside its restore window.");
            asset = await DbCommandAdapter.ForOwnedConnection(db, tx, ct).ScalarAsync<int>("SELECT FileAssetId FROM dbo.Documents WHERE DocumentId=@id", new
            {
                id
            });
        }
        else if (current.IsDeleted)
            throw new ApiProblem(409, "The document is already deleted.");
        if (asset is int assetId)
        {
            var key = await DbCommandAdapter.ForOwnedConnection(db, tx, ct).SingleOrDefaultAsync<string>("SELECT StorageKey FROM dbo.FileAsset WHERE Id=@assetId AND IsDeleted=0 AND AssetPurpose='Document'", new
            {
                assetId
            });
            if (key is null || !storage.Exists(key))
                throw new ApiProblem(410, "Retained file content is unavailable.");
        }
        var previousVersion = await DbCommandAdapter.ForOwnedConnection(db, tx, ct).ScalarAsync<int>("SELECT MAX(VersionNo) FROM dbo.DocumentFileVersions WHERE DocumentId=@id", new
        {
            id
        });
        await DbCommandAdapter.ForOwnedConnection(db, tx, ct).ExecuteAsync("""
            UPDATE dbo.Documents SET FileAssetId=COALESCE(@asset,FileAssetId),IsDeleted=CASE WHEN @action='delete' THEN 1 ELSE 0 END,
              DeletedUtc=CASE WHEN @action='delete' THEN SYSUTCDATETIME() ELSE NULL END,
              DeletedByUserId=CASE WHEN @action='delete' THEN @UserId ELSE NULL END,
              RestoreUntilUtc=CASE WHEN @action='delete' THEN DATEADD(day,@restoreDays,SYSUTCDATETIME()) ELSE NULL END,
              ModifiedUtc=SYSUTCDATETIME(),ModifiedByUserId=@UserId
            WHERE DocumentId=@id AND RowVersion=@expected;
            IF @action='restore-version' AND @previousVersion=(SELECT MAX(VersionNo) FROM dbo.DocumentFileVersions WHERE DocumentId=@id)
              INSERT dbo.DocumentFileVersions(DocumentId,FileAssetId,VersionNo,CreatedUtc,CreatedByUserId) SELECT @id,@asset,MAX(VersionNo)+1,SYSUTCDATETIME(),@UserId FROM dbo.DocumentFileVersions WHERE DocumentId=@id;
            INSERT dbo.DocumentOperations(UserId,OperationId,DocumentId,Action,VersionId) VALUES(@UserId,@OperationId,@id,@action,@VersionId);
            """, new
        {
            id,
            asset,
            action,
            restoreDays,
            owner.UserId,
            input.OperationId,
            input.VersionId,
            expected,
            previousVersion
        });
        await tx.CommitAsync(ct);
        return await LifecycleAsync(id, owner, ct);
    }
    internal async Task<DocumentRecord> CreateOnce(EntityOwner owner, string title, IStagedAsset file, Guid operationId, CancellationToken ct)
    {
        await using var trace = appLog is null ? null : await appLog.TrackAsync(nameof(DocumentRepository), nameof(CreateOnce));
        await using var db = connections.Create();
        await db.OpenAsync(ct);
        await using var tx = await db.BeginTransactionAsync(ct);
        await MasterDataWrite.Lock(db, tx, ct);
        await EntityOwnerAccess.VerifyOwner(db, tx, owner, ct);
        var existing = await DbCommandAdapter.ForOwnedConnection(db, tx, ct).SingleOrDefaultAsync<UploadOperation>("SELECT DocumentId,ContentHash,EntityTypeId,EntityId FROM dbo.DocumentOperations WHERE UserId=@UserId AND OperationId=@operationId", new
        {
            owner.UserId,
            operationId
        });
        if (existing is not null)
        {
            if (existing.EntityTypeId != owner.EntityTypeId || existing.EntityId != owner.EntityId || existing.ContentHash is null || !existing.ContentHash.AsSpan().SequenceEqual(file.Sha256))
                throw OwnedRecordInput.Conflict();
            var prior = await Read(db, tx, existing.DocumentId, owner, ct);
            await tx.CommitAsync(ct);
            return prior;
        }
        var asset = await InsertAsset(db, tx, owner.UserId, file, ct);
        var id = await DbCommandAdapter.ForOwnedConnection(db, tx, ct).ScalarAsync<int>("DECLARE @created TABLE(Id int); INSERT dbo.Documents(EntityTypeId,EntityId,Title,FileAssetId,CreatedByUserId) OUTPUT INSERTED.DocumentId INTO @created VALUES(@EntityTypeId,@EntityId,@title,@asset,@UserId); SELECT Id FROM @created;", new
        {
            owner.EntityTypeId,
            owner.EntityId,
            title,
            asset,
            owner.UserId
        });
        await DbCommandAdapter.ForOwnedConnection(db, tx, ct).ExecuteAsync("INSERT dbo.DocumentOperations(UserId,OperationId,DocumentId,Action,ContentHash,EntityTypeId,EntityId) VALUES(@UserId,@operationId,@id,'upload',@Sha256,@EntityTypeId,@EntityId)", new
        {
            owner.UserId,
            operationId,
            id,
            file.Sha256,
            owner.EntityTypeId,
            owner.EntityId
        });
        var saved = await Read(db, tx, id, owner, ct);
        await tx.CommitAsync(ct);
        return saved;
    }
    private sealed record LifecycleOperation(int DocumentId, string Action, int? VersionId);
    private sealed record UploadOperation(int DocumentId, byte[]? ContentHash, int? EntityTypeId, string? EntityId);
}
