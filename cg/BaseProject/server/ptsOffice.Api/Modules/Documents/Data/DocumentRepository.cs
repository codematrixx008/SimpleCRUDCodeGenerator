using System.Data.Common;
using Dapper;
using ptsOffice.Api.Infrastructure.Database;
using ptsOffice.Api.Infrastructure.Files;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Infrastructure.RelatedRecords;
using ptsOffice.Api.Shared.Application;
using ptsOffice.Api.Modules.AppChoices;

namespace ptsOffice.Api.Modules.Documents;
public sealed partial class DocumentRepository(SqlConnectionFactory connections,
    DbExecutor commands, AppChoiceReferenceValidator choiceValidator, IUtilLog? appLog = null) : IDocumentRepository
{
    // Read Operations

    public async Task<DocumentRecord> GetAsync(int id, EntityOwner owner, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(DocumentRepository), "Get");
        try
        {
            await using var db = connections.Create();
            return MethodLogScope.Result<DocumentRecord>(_methodLog, await Read(db, null, id, owner, ct));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    public async Task<DocumentContent> ContentAsync(int id, EntityOwner owner, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(DocumentRepository), "Content");
        try
        {
            return MethodLogScope.Result<DocumentContent>(_methodLog, await commands.QuerySingleOrDefaultAsync<DocumentContent>($"""
            SELECT f.StorageKey,f.OriginalName,f.MimeType FROM dbo.Documents d {AssetJoin}
            WHERE d.DocumentId=@Id AND {OwnerPredicate};
            """, new
            {
                id,
                owner.EntityTypeId,
                owner.EntityId
            }, ct: ct) ?? throw Missing());
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    // Write Operations

    // Typed application boundary. The existing SQL methods below remain the
    // canonical transaction, lock and error-handling implementation.
    public Task<DocumentRecord> CreateAsync(CreateDocumentCommand command, CancellationToken ct) =>
        Create(command.Owner, command.Title, command.DocumentTypeChoiceId, command.File, ct);

    public Task<DocumentRecord> PatchAsync(PatchDocumentCommand command, CancellationToken ct) =>
        Patch(command.Id, command.Owner,
            new DocumentPatch(command.Title.IsSpecified ? command.Title.Value : null,
                command.DocumentTypeChoiceId.IsSpecified, command.DocumentTypeChoiceId.Value,
                command.ExpectedVersion), ct);

    public Task<DocumentRecord> ReplaceAsync(ReplaceDocumentFileCommand command, CancellationToken ct) =>
        Replace(command.Id, command.Owner, command.ExpectedVersion, command.File, ct);

    // Validation Operations

    public async Task ValidateTypeAsync(int? choice, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(DocumentRepository), "ValidateType");
        try
        {
            await using var db = connections.Create();
            await ValidateType(db, null, choice, null, ct);
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    private const string OwnerPredicate = "d.EntityTypeId=@EntityTypeId AND d.EntityId=@EntityId AND d.IsDeleted=0";
    private const string AssetJoin = "JOIN dbo.FileAsset f ON f.Id=d.FileAssetId AND f.IsDeleted=0 AND f.AssetPurpose='Document'";
    private const string Projection = """
        d.DocumentId,d.EntityTypeId,d.EntityId,d.FileAssetId,d.Title,d.DocumentTypeChoiceId,
        f.OriginalName AS OriginalFileName,f.MimeType,f.ByteLength,
        d.CreatedUtc,d.CreatedByUserId,d.ModifiedUtc,d.ModifiedByUserId,d.RowVersion
        """;
    internal async Task<DocumentRecord> Create(EntityOwner owner, string title, int? choice, IStagedAsset file, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(DocumentRepository), nameof(Create));
        try
        {
            await using var db = connections.Create();
            await db.OpenAsync(ct);
            await using var tx = await db.BeginTransactionAsync(ct);
            await MasterDataWrite.Lock(db, tx, ct);
            await EntityOwnerAccess.VerifyOwner(db, tx, owner, ct);
            await ValidateType(db, tx, choice, null, ct);
            var assetId = await InsertAsset(db, tx, owner.UserId, file, ct);
            var id = await DbCommandAdapter.ForOwnedConnection(db, tx, ct).ScalarAsync<int>("""
            DECLARE @created TABLE(Id int);
            INSERT dbo.Documents(EntityTypeId,EntityId,Title,DocumentTypeChoiceId,FileAssetId,CreatedByUserId)
            OUTPUT INSERTED.DocumentId INTO @created VALUES(@EntityTypeId,@EntityId,@Title,@Choice,@AssetId,@UserId);
            SELECT Id FROM @created;
            """, new
            {
                owner.EntityTypeId,
                owner.EntityId,
                owner.UserId,
                title,
                choice,
                assetId
            });
            var saved = await Read(db, tx, id, owner, ct);
            await tx.CommitAsync(ct);
            return MethodLogScope.Result<DocumentRecord>(_methodLog, saved);
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    internal async Task<DocumentRecord> Patch(int id, EntityOwner owner, DocumentPatch patch, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(DocumentRepository), nameof(Patch));
        try
        {
            await using var db = connections.Create();
            await db.OpenAsync(ct);
            await using var tx = await db.BeginTransactionAsync(ct);
            await MasterDataWrite.Lock(db, tx, ct);
            await EntityOwnerAccess.VerifyOwner(db, tx, owner, ct);
            var current = await Read(db, tx, id, owner, ct);
            if (!current.RowVersion.AsSpan().SequenceEqual(patch.ExpectedVersion))
                throw OwnedRecordInput.Conflict();
            var title = patch.Title ?? current.Title;
            var choice = patch.HasDocumentType ? patch.DocumentTypeChoiceId : current.DocumentTypeChoiceId;
            await ValidateType(db, tx, choice, current.DocumentTypeChoiceId, ct);
            var updated = await DbCommandAdapter.ForOwnedConnection(db, tx, ct).ExecuteAsync($"""
            UPDATE d SET Title=@Title,DocumentTypeChoiceId=@Choice,ModifiedUtc=SYSUTCDATETIME(),ModifiedByUserId=@UserId
            FROM dbo.Documents d WHERE d.DocumentId=@Id AND {OwnerPredicate} AND d.RowVersion=@ExpectedVersion;
            """, new
            {
                id,
                owner.EntityTypeId,
                owner.EntityId,
                owner.UserId,
                title,
                choice,
                patch.ExpectedVersion
            });
            if (updated != 1)
                throw OwnedRecordInput.Conflict();
            var saved = await Read(db, tx, id, owner, ct);
            await tx.CommitAsync(ct);
            return MethodLogScope.Result<DocumentRecord>(_methodLog, saved);
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    internal async Task<DocumentRecord> Replace(int id, EntityOwner owner, byte[] expectedVersion, IStagedAsset file, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(DocumentRepository), nameof(Replace));
        try
        {
            await using var db = connections.Create();
            await db.OpenAsync(ct);
            await using var tx = await db.BeginTransactionAsync(ct);
            await MasterDataWrite.Lock(db, tx, ct);
            await EntityOwnerAccess.VerifyOwner(db, tx, owner, ct);
            var current = await Read(db, tx, id, owner, ct);
            if (!current.RowVersion.AsSpan().SequenceEqual(expectedVersion))
                throw OwnedRecordInput.Conflict();
            var assetId = await InsertAsset(db, tx, owner.UserId, file, ct);
            var updated = await DbCommandAdapter.ForOwnedConnection(db, tx, ct).ExecuteAsync($"""
            UPDATE d SET FileAssetId=@AssetId,ModifiedUtc=SYSUTCDATETIME(),ModifiedByUserId=@UserId
            FROM dbo.Documents d WHERE d.DocumentId=@Id AND {OwnerPredicate} AND d.RowVersion=@ExpectedVersion;
            """, new
            {
                id,
                owner.EntityTypeId,
                owner.EntityId,
                owner.UserId,
                assetId,
                expectedVersion
            });
            if (updated != 1)
                throw OwnedRecordInput.Conflict();
            var saved = await Read(db, tx, id, owner, ct);
            await tx.CommitAsync(ct);
            return MethodLogScope.Result<DocumentRecord>(_methodLog, saved);
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    private static async Task<DocumentRecord> Read(DbConnection db, DbTransaction? tx, int id, EntityOwner owner, CancellationToken ct) => await DbCommandAdapter.ForOwnedConnection(db, tx, ct).SingleOrDefaultAsync<DocumentRecord>($"""
            SELECT {Projection} FROM dbo.Documents d {AssetJoin}
            WHERE d.DocumentId=@Id AND {OwnerPredicate};
            """, new { id, owner.EntityTypeId, owner.EntityId }) ?? throw Missing();
    private static Task<int> InsertAsset(DbConnection db, DbTransaction tx, int userId, IStagedAsset file, CancellationToken ct) => DbCommandAdapter.ForOwnedConnection(db, tx, ct).ScalarAsync<int>("""
            INSERT dbo.FileAsset(StorageKey,OriginalName,MimeType,ByteLength,Sha256,UploadedByUserId,AssetPurpose)
            OUTPUT INSERTED.Id VALUES(@StorageKey,@OriginalName,@MimeType,@ByteLength,@Sha256,@UserId,'Document');
            """, new { file.StorageKey, file.OriginalName, file.MimeType, file.ByteLength, file.Sha256, userId });
    private async Task ValidateType(DbConnection db, DbTransaction? tx, int? choice, int? prior, CancellationToken ct)
    {
        if (!await choiceValidator.IsValidAsync(DbCommandAdapter.ForOwnedConnection(db, tx, ct), choice, prior,
            AppChoiceGroupIds.DocumentType, AppChoiceSelectionPolicy.DocumentSkipUnchangedOtherwiseRequireActive))
            throw OwnedRecordInput.Invalid("documentTypeChoiceId", "Choose an active document type.");
    }

    private static ApiProblem Missing() => new(404, "Document was not found.", code: "NOT_FOUND");
}
