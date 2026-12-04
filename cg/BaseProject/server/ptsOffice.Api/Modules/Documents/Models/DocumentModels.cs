namespace ptsOffice.Api.Modules.Documents;

public sealed record DocumentRecord(int DocumentId, int EntityTypeId, string EntityId, int FileAssetId,
    string Title, int? DocumentTypeChoiceId, string OriginalFileName, string MimeType, long ByteLength,
    DateTime CreatedUtc, int CreatedByUserId, DateTime? ModifiedUtc, int? ModifiedByUserId, byte[] RowVersion);
public sealed record DocumentContent(string StorageKey, string OriginalName, string MimeType);
internal sealed record DocumentPatch(string? Title, bool HasDocumentType, int? DocumentTypeChoiceId, byte[] ExpectedVersion);
