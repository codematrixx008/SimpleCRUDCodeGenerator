using ptsOffice.Api.Infrastructure.RelatedRecords;
using ptsOffice.Api.Shared.Application;

namespace ptsOffice.Api.Modules.Notes;

public sealed record CreateNoteCommand(EntityOwner Owner, string Subject, string NoteHtml);

/// <summary>Missing PATCH members are not SQL NULL. The strict HTTP parser rejects
/// explicit null for supplied note subject/body and maintains rowVersion parsing.</summary>
public sealed record PatchNoteCommand(
    int Id, EntityOwner Owner, FieldChange<string> Subject,
    FieldChange<string> NoteHtml, byte[] ExpectedVersion);
