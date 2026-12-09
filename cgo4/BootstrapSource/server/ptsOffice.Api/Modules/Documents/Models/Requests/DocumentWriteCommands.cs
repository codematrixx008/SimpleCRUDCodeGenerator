using ptsOffice.Api.Infrastructure.RelatedRecords;
using ptsOffice.Api.Shared.Application;

namespace ptsOffice.Api.Modules.Documents;

public sealed record CreateDocumentCommand(
    EntityOwner Owner, string Title, int? DocumentTypeChoiceId, IStagedAsset File);

public sealed record PatchDocumentCommand(
    int Id, EntityOwner Owner, FieldChange<string> Title,
    FieldChange<int?> DocumentTypeChoiceId, byte[] ExpectedVersion);

public sealed record ReplaceDocumentFileCommand(
    int Id, EntityOwner Owner, byte[] ExpectedVersion, IStagedAsset File);

public sealed record BatchDocumentCreateCommand(
    EntityOwner Owner, string Title, IStagedAsset File, Guid OperationId);

public sealed record DocumentLifecycleCommand(
    int Id, EntityOwner Owner, string Operation, string? RowVersion,
    Guid OperationId, int? VersionId, int RestoreDays);
