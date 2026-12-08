using System.Data.Common;
using Dapper;
using ptsOffice.Api.Infrastructure.Database;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Infrastructure.RelatedRecords;

namespace ptsOffice.Api.Modules.Notes;
public sealed class NoteRepository(DbExecutor commands, IUtilLog? appLog = null) : INoteRepository
{
    // Read Operations

    public async Task<NoteRecord> GetAsync(int id, EntityOwner owner, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(NoteRepository), "Get");
        try
        {
            return MethodLogScope.Result<NoteRecord>(_methodLog, await Read(id, owner, ct));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    // Write Operations

    // The original SQL methods are kept intact; typed entrypoints cannot accept raw JSON.
    public Task<NoteRecord> CreateAsync(CreateNoteCommand command, CancellationToken ct) =>
        Create(command.Owner, command.Subject, command.NoteHtml, ct);

    public Task<NoteRecord> PatchAsync(PatchNoteCommand command, CancellationToken ct) =>
        Patch(command.Id, command.Owner, new NotePatch(
            command.Subject.IsSpecified ? command.Subject.Value : null,
            command.NoteHtml.IsSpecified ? command.NoteHtml.Value : null,
            command.ExpectedVersion), ct);

    private const string OwnerPredicate = "EntityTypeId=@EntityTypeId AND EntityId=@EntityId AND IsDeleted=0";
    internal async Task<NoteRecord> Create(EntityOwner owner, string subject, string noteHtml, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(NoteRepository), nameof(Create));
        try
        {
            return await commands.ExecuteMasterDataAsync<NoteRecord>(async token =>
            {
                await commands.UseTransactionAsync((db, tx, commandToken) => EntityOwnerAccess.VerifyOwner(db, tx, owner, commandToken), ct);
                var id = await commands.ExecuteScalarAsync<int>("""
                INSERT dbo.Notes(EntityTypeId,EntityId,Subject,NoteHtml,CreatedByUserId)
                OUTPUT INSERTED.NoteId VALUES(@EntityTypeId,@EntityId,@Subject,@NoteHtml,@UserId);
                """, new
                {
                    owner.EntityTypeId,
                    owner.EntityId,
                    owner.UserId,
                    subject,
                    noteHtml
                }, ct: ct);
                var saved = await Read(id, owner, ct);
                return MethodLogScope.Result<NoteRecord>(_methodLog, saved);
            }, ct);
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    internal async Task<NoteRecord> Patch(int id, EntityOwner owner, NotePatch patch, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(NoteRepository), nameof(Patch));
        try
        {
            return await commands.ExecuteMasterDataAsync<NoteRecord>(async token =>
            {
                await commands.UseTransactionAsync((db, tx, commandToken) => EntityOwnerAccess.VerifyOwner(db, tx, owner, commandToken), ct);
                var current = await Read(id, owner, ct);
                var subject = patch.Subject ?? current.Subject;
                var noteHtml = patch.NoteHtml ?? current.NoteHtml;
                var updated = await commands.ExecuteAsync($"""
                UPDATE dbo.Notes SET Subject=@Subject,NoteHtml=@NoteHtml,ModifiedUtc=SYSUTCDATETIME(),ModifiedByUserId=@UserId
                WHERE NoteId=@Id AND {OwnerPredicate} AND RowVersion=@ExpectedVersion;
                """, new
                {
                    id,
                    owner.EntityTypeId,
                    owner.EntityId,
                    owner.UserId,
                    subject,
                    noteHtml,
                    patch.ExpectedVersion
                }, ct: ct);
                if (updated != 1)
                    throw OwnedRecordInput.Conflict();
                var saved = await Read(id, owner, ct);
                return MethodLogScope.Result<NoteRecord>(_methodLog, saved);
            }, ct);
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    private async Task<NoteRecord> Read(int id, EntityOwner owner, CancellationToken ct) => await commands.QuerySingleOrDefaultAsync<NoteRecord>($"""
            SELECT NoteId,EntityTypeId,EntityId,Subject,NoteHtml,CreatedUtc,CreatedByUserId,ModifiedUtc,ModifiedByUserId,RowVersion
            FROM dbo.Notes WHERE NoteId=@Id AND {OwnerPredicate};
            """, new { id, owner.EntityTypeId, owner.EntityId }, ct: ct) ?? throw new ApiProblem(404, "Note was not found.", code: "NOT_FOUND");
}
