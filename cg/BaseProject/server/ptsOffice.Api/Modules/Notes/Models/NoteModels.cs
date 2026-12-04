namespace ptsOffice.Api.Modules.Notes;

public sealed record NoteRecord(int NoteId, int EntityTypeId, string EntityId, string Subject, string NoteHtml,
    DateTime CreatedUtc, int CreatedByUserId, DateTime? ModifiedUtc, int? ModifiedByUserId, byte[] RowVersion);
public sealed record NoteCreate(int EntityTypeId, string? EntityId, string? Subject, string? NoteHtml);
internal sealed record NotePatch(string? Subject, string? NoteHtml, byte[] ExpectedVersion);
